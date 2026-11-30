import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { aggregateIngredients } from "@/lib/groceryAggregator";
import { getGroceryHouseholdContext } from "@/lib/grocery-household";
import type { Ingredient, PantryItem, Recipe } from "@/types";

// ─── Helper: fetch items, gracefully handling missing soft_deleted column ─────
async function fetchItems(admin: ReturnType<typeof createAdminClient>, listId: string) {
  // Try with soft_deleted filter (v2 schema)
  const { data, error } = await admin
    .from("grocery_items")
    .select("*")
    .eq("list_id", listId)
    .eq("soft_deleted", false)
    .order("category", { ascending: true })
    .order("name", { ascending: true });

  if (!error) return data || [];

  // Migration not yet run — return all items
  const { data: fallback } = await admin
    .from("grocery_items")
    .select("*")
    .eq("list_id", listId)
    .order("category", { ascending: true })
    .order("name", { ascending: true });
  return fallback || [];
}

// ─── GET ─────────────────────────────────────────────────────────────────────
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const params = request.nextUrl.searchParams;
  const dateStart = params.get("date_start") ?? params.get("week_start");
  if (!dateStart) return NextResponse.json({ error: "date_start required" }, { status: 400 });

  const dateEnd = params.get("date_end") ?? (() => {
    const d = new Date(dateStart + "T12:00:00");
    d.setDate(d.getDate() + 6);
    return d.toISOString().split("T")[0];
  })();

  const admin = createAdminClient();

  // Resolve canonical list owner + household member IDs/names in 1-2 hops
  // (previously queried household_members 3 separate times sequentially).
  const { canonicalUserId, allUserIds, profileMap } = await getGroceryHouseholdContext(admin, user.id, true);

  // ── Parallel batch 1: grocery list + planned meals ────────────────────────
  const [listRes, mealsRes] = await Promise.all([
    admin.from("grocery_lists").select("*").eq("user_id", canonicalUserId).eq("week_start", dateStart).maybeSingle(),
    admin
      .from("meal_plans")
      .select("id, user_id, planned_date, meal_type, servings, created_at, recipe:recipes(id, title, image_url, prep_time_minutes, cook_time_minutes)")
      .in("user_id", allUserIds)
      .gte("planned_date", dateStart)
      .lte("planned_date", dateEnd)
      .not("recipe_id", "is", null)
      .order("planned_date", { ascending: true }),
  ]);

  const list = listRes.data;
  const ownItems = list ? await fetchItems(admin, list.id) : [];

  // Detect changes in memory from mealsRes (no extra change-detection DB query!)
  const mealRows = mealsRes.data ?? [];
  const currentMealCount = mealRows.length;
  const generatedAtMs = list?.generated_at ? Date.parse(list.generated_at) : null;
  const hasNewerMeal =
    generatedAtMs != null &&
    mealRows.some((m: { created_at?: string | null }) => m.created_at && Date.parse(m.created_at) > generatedAtMs);
  const meal_plan_changed = hasNewerMeal || (list?.meal_count != null && currentMealCount !== list.meal_count);

  // Annotate meals with owner info (used for the meal cards at top of grocery)
  const meals = mealRows.map((m: { user_id: string }) => ({
    ...m,
    is_household: m.user_id !== user.id,
    owner_name: m.user_id !== user.id ? (profileMap.get(m.user_id) || "Housemate") : null,
  }));

  return NextResponse.json({
    list,
    items: ownItems,
    householdItems: [], // Deprecated: list is now shared at canonical owner; kept for client compat
    householdMembers: [...profileMap.entries()].map(([user_id, display_name]) => ({ user_id, display_name })),
    meal_plan_changed,
    meals,
  }, { headers: { "Cache-Control": "private, max-age=5, stale-while-revalidate=15" } });
}

// ─── POST (generate / regenerate) ────────────────────────────────────────────
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const dateStart: string = body.date_start ?? body.week_start;
    if (!dateStart) return NextResponse.json({ error: "date_start required" }, { status: 400 });

    const dateEnd: string = body.date_end ?? (() => {
      const d = new Date(dateStart + "T12:00:00");
      d.setDate(d.getDate() + 6);
      return d.toISOString().split("T")[0];
    })();

    const admin = createAdminClient();

    // Resolve canonical owner + all household plan users in 1-2 hops
    const { canonicalUserId, allUserIds: planUserIds } = await getGroceryHouseholdContext(admin, user.id, false);

    // ── Fetch meal plans (own + household) & pantry items in parallel ────────
    const [{ data: plans }, { data: pantryItems }] = await Promise.all([
      admin
        .from("meal_plans")
        .select("*, recipe:recipes(id, title, ingredients)")
        .in("user_id", planUserIds)
        .gte("planned_date", dateStart)
        .lte("planned_date", dateEnd)
        .not("recipe_id", "is", null),
      admin
        .from("pantry_items")
        .select("*")
        .eq("user_id", user.id),
    ]);

    if (!plans || plans.length === 0) {
      // No meals for this week. If a list already exists, its derived items
      // are stale (e.g. the user just removed the last meal). Clear them so
      // the grocery view stays in sync. Custom items are preserved. If no
      // list exists yet, nothing to do — surface an error so the UI knows.
      const { data: existingList } = await admin
        .from("grocery_lists")
        .select("*")
        .eq("user_id", canonicalUserId)
        .eq("week_start", dateStart)
        .maybeSingle();

      if (!existingList) {
        return NextResponse.json({ error: "No meals planned for this range" }, { status: 400 });
      }

      await Promise.all([
        admin
          .from("grocery_items")
          .delete()
          .eq("list_id", existingList.id)
          .eq("is_custom", false),
        admin
          .from("grocery_lists")
          .update({ generated_at: new Date().toISOString(), meal_count: 0 })
          .eq("id", existingList.id)
          .then(() => {}, () => {}),
      ]);

      const [finalItems, { data: updatedList }] = await Promise.all([
        fetchItems(admin, existingList.id),
        admin.from("grocery_lists").select("*").eq("id", existingList.id).single(),
      ]);

      return NextResponse.json({ list: updatedList ?? existingList, items: finalItems });
    }

    // ── Aggregate ingredients ─────────────────────────────────────────────────
    // Dedupe by recipe_id: leftovers (same recipe across multiple meal_plans
    // rows) should count once toward groceries — one cook, one shopping run.
    const seenRecipeIds = new Set<string>();
    const recipeIngredients: { recipeTitle: string; ingredients: Ingredient[] }[] = [];
    for (const p of plans) {
      if (!p.recipe || !p.recipe_id) continue;
      if (seenRecipeIds.has(p.recipe_id)) continue;
      seenRecipeIds.add(p.recipe_id);
      recipeIngredients.push({
        recipeTitle: (p.recipe as Recipe).title,
        ingredients: (p.recipe as Recipe).ingredients as Ingredient[],
      });
    }

    const aggregated = aggregateIngredients(recipeIngredients, (pantryItems as PantryItem[]) || []);

    // ── Step 1: Upsert grocery list with ORIGINAL columns only ────────────────
    // (safe even if v2 migration hasn't been run). Use the canonical owner so
    // household members all upsert into the same row.
    const { data: list, error: listError } = await admin
      .from("grocery_lists")
      .upsert(
        { user_id: canonicalUserId, week_start: dateStart, updated_at: new Date().toISOString() },
        { onConflict: "user_id,week_start" }
      )
      .select()
      .single();

    if (listError || !list) throw listError || new Error("Failed to create grocery list");

    // ── Step 2 & 3: Update v2 tracking columns + load existing items in parallel ─
    const [, { data: existingItems }] = await Promise.all([
      admin
        .from("grocery_lists")
        .update({ date_end: dateEnd, generated_at: new Date().toISOString(), meal_count: plans.length })
        .eq("id", list.id)
        .then(() => {}, () => {}),
      admin
        .from("grocery_items")
        .select("*")
        .eq("list_id", list.id),
    ]);

    const existing = existingItems || [];

    // When user explicitly regenerates, don't carry over soft-deleted state —
    // they want a fresh list. Only preserve checked state and user overrides.
    const checkedNames = new Set(
      existing.filter((i: any) => !i.is_custom && i.checked && !i.soft_deleted).map((i: any) => i.name)
    );
    type Override = { name_override: string | null; amount_override: string | null; unit_override: string | null; category_override: string | null };
    const overrideMap = new Map<string, Override>(
      existing
        .filter((i: any) => !i.is_custom && (i.name_override || i.amount_override || i.unit_override || i.category_override))
        .map((i: any) => [i.name, { name_override: i.name_override, amount_override: i.amount_override, unit_override: i.unit_override, category_override: i.category_override }])
    );

    // ── Step 4: Delete existing generated items ───────────────────────────────
    await admin.from("grocery_items").delete().eq("list_id", list.id).eq("is_custom", false);

    // ── Step 5: Insert new items (v2 columns with fallback to base schema) ────
    if (aggregated.length > 0) {
      const baseItems = aggregated.map((item) => ({
        list_id: list.id,
        name: item.name,
        amount: item.amount,
        unit: item.unit,
        category: item.category,
        recipe_sources: item.recipeSources,
        checked: checkedNames.has(item.name),
        is_custom: false,
        in_pantry: item.inPantry,
      }));

      const v2Items = baseItems.map((base, idx) => {
        const name = aggregated[idx].name;
        const ov = overrideMap.get(name);
        return {
          ...base,
          soft_deleted: false,
          name_override: ov?.name_override ?? null,
          amount_override: ov?.amount_override ?? null,
          unit_override: ov?.unit_override ?? null,
          category_override: ov?.category_override ?? null,
        };
      });

      // Try v2 insert first; if v2 columns don't exist, fall back to base
      const { error: v2Err } = await admin.from("grocery_items").insert(v2Items);
      if (v2Err) {
        const { error: baseErr } = await admin.from("grocery_items").insert(baseItems);
        if (baseErr) throw baseErr;
      }
    }

    // ── Step 6: Fetch final items + refreshed list row in parallel ────────────
    const [finalItems, { data: updatedList }] = await Promise.all([
      fetchItems(admin, list.id),
      admin.from("grocery_lists").select("*").eq("id", list.id).single(),
    ]);

    return NextResponse.json({ list: updatedList ?? list, items: finalItems });
  } catch (error) {
    console.error("Grocery list error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to generate grocery list" },
      { status: 500 }
    );
  }
}
