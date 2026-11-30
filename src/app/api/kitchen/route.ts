import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";

// My Kitchen, in three parts:
//   tonight — what's planned for today (or the next planned meal)
//   feed    — ONE newest-first stream of everything landing in your kitchen:
//             your saves, your household's, and saves from your tables
//   ranked  — what you've cooked: Beli-ranked cooks first, then unranked ones
// ?today=YYYY-MM-DD is the viewer's LOCAL date (the server can't know it).

type FeedItem = { key: string; source: "you" | "household" | "table"; title: string; image: string | null; by: string | null; href: string | null; at: string };
type RankedItem = { key: string; title: string; image: string | null; score: number | null; sentiment: string | null; href: string | null };
type Rec = { title: string | null; image_url: string | null };
type PlanRow = { user_id: string; planned_date: string; meal_type: string | null; recipe_id: string; recipes: Rec | Rec[] | null };

const DATE_RX = /^\d{4}-\d{2}-\d{2}$/;
function one<T>(v: T | T[] | null | undefined): T | null { return Array.isArray(v) ? v[0] ?? null : v ?? null; }

export async function GET(request: Request) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to open your kitchen." }, { status: 401 });
  const today = new URL(request.url).searchParams.get("today");
  const validToday = Boolean(today && DATE_RX.test(today));

  // Compute Monday 00:00 of the viewer's week up front so cooking_logs can run in Batch 1.
  const baseDate = validToday ? new Date(`${today}T12:00:00Z`) : new Date();
  const dow = (baseDate.getUTCDay() + 6) % 7; // 0 = Mon
  const monday = new Date(baseDate.getTime() - dow * 86400000);
  const weekStartIso = monday.toISOString().slice(0, 10);

  const admin = createAdminClient();

  // ── Batch 1: fire ALL independent queries in one parallel round-trip ───────
  // Previously these ran across 10 sequential round-trips.
  const [
    profile,
    recipes,
    cooks,
    saved,
    hhRes,
    crewRes,
    ownPlansRes,
    ratingsRes,
    goalRow,
    prefRow,
    logsRes,
    imessageRes,
  ] = await Promise.all([
    sb.from("user_profiles").select("display_name").eq("user_id", user.id).maybeSingle(),
    sb.from("recipes").select("id,title,image_url,created_at", { count: "exact" }).eq("user_id", user.id).order("created_at", { ascending: false }).limit(12),
    sb.from("cooks").select("id,title,photo_url,source_recipe_id,created_at", { count: "exact" }).eq("user_id", user.id).order("created_at", { ascending: false }).limit(20),
    sb.from("saves").select("created_at, cook:cooks(id,title,photo_url,source_recipe_id,author_name)").eq("user_id", user.id).order("created_at", { ascending: false }).limit(12),
    admin.from("household_members").select("household_id").eq("user_id", user.id),
    admin.from("crew_members").select("crew_id").eq("user_id", user.id),
    validToday
      ? admin.from("meal_plans").select("user_id,planned_date,meal_type,recipe_id,recipes(title,image_url)").eq("user_id", user.id).gte("planned_date", today!).order("planned_date", { ascending: true }).limit(12)
      : Promise.resolve({ data: [] as unknown[] }),
    Promise.resolve(admin.from("cook_ratings").select("recipe_id,score,sentiment,recipes(title,image_url)").eq("user_id", user.id).order("score", { ascending: false }).limit(10)).catch(() => ({ data: null })),
    Promise.resolve(admin.from("cooking_goals").select("weekly_target").eq("user_id", user.id).maybeSingle()).catch(() => ({ data: null })),
    Promise.resolve(admin.from("user_preferences").select("household_size").eq("user_id", user.id).maybeSingle()).catch(() => ({ data: null })),
    Promise.resolve(admin.from("cooking_logs").select("cooked_at").eq("user_id", user.id).gte("cooked_at", `${weekStartIso}T00:00:00Z`)).catch(() => ({ data: null })),
    Promise.resolve(admin.from("imessage_links").select("user_id", { head: true, count: "exact" }).eq("user_id", user.id)).catch(() => ({ count: 0 })),
  ]);

  if ([profile, recipes, cooks, saved].some((r) => r.error)) {
    return NextResponse.json({ error: "Your kitchen could not be loaded. Please retry." }, { status: 503 });
  }

  const hhIds = (hhRes.data ?? []).map((r: { household_id: string }) => r.household_id);
  const crewIds = (crewRes.data ?? []).map((r: { crew_id: string }) => r.crew_id);

  // ── Batch 2 (skipped completely for solo users without tables) ─────────────
  let hhPeerIds: string[] = [];
  let crewPeerIds: string[] = [];
  if (hhIds.length || crewIds.length) {
    const [hm, cm] = await Promise.all([
      hhIds.length
        ? Promise.resolve(admin.from("household_members").select("user_id").in("household_id", hhIds).neq("user_id", user.id)).catch(() => ({ data: [] as { user_id: string }[] }))
        : Promise.resolve({ data: [] as { user_id: string }[] }),
      crewIds.length
        ? Promise.resolve(admin.from("crew_members").select("user_id").in("crew_id", crewIds).neq("user_id", user.id)).catch(() => ({ data: [] as { user_id: string }[] }))
        : Promise.resolve({ data: [] as { user_id: string }[] }),
    ]);
    hhPeerIds = [...new Set((hm.data ?? []).map((r: { user_id: string }) => r.user_id))];
    crewPeerIds = (cm.data ?? []).map((r: { user_id: string }) => r.user_id);
  }
  const people = new Set([...hhPeerIds, ...crewPeerIds]).size;

  // ── Batch 3 (skipped completely unless user has household peers) ───────────
  const household: FeedItem[] = [];
  let peerPlans: PlanRow[] = [];
  if (hhPeerIds.length) {
    try {
      const [hr, profs, pPlans] = await Promise.all([
        admin.from("recipes").select("id,title,image_url,user_id,created_at").in("user_id", hhPeerIds).order("created_at", { ascending: false }).limit(12),
        admin.from("user_profiles").select("user_id,display_name").in("user_id", hhPeerIds),
        validToday
          ? admin.from("meal_plans").select("user_id,planned_date,meal_type,recipe_id,recipes(title,image_url)").in("user_id", hhPeerIds).gte("planned_date", today!).order("planned_date", { ascending: true }).limit(12)
          : Promise.resolve({ data: [] as unknown[] }),
      ]);
      const names = new Map((profs.data ?? []).map((p: { user_id: string; display_name: string | null }) => [p.user_id, p.display_name]));
      for (const r of (hr.data ?? []) as { id: string; title: string | null; image_url: string | null; user_id: string; created_at: string }[]) {
        household.push({
          key: `h-${r.id}`,
          source: "household",
          title: r.title || "A recipe",
          image: r.image_url,
          by: (names.get(r.user_id) as string) || "your housemate",
          href: `/recipes/${r.id}`,
          at: r.created_at,
        });
      }
      peerPlans = (pPlans.data ?? []) as unknown as PlanRow[];
    } catch { /* feed still works without household items */ }
  }

  // ── feed: one stream, newest first ──────────────────────────────────────────
  const ownRows = (recipes.data ?? []) as { id: string; title: string | null; image_url: string | null; created_at: string }[];
  const mine: FeedItem[] = ownRows.map((r) => ({ key: `r-${r.id}`, source: "you", title: r.title || "A recipe", image: r.image_url, by: null, href: `/recipes/${r.id}`, at: r.created_at }));
  type SavedCook = { id: string; title: string | null; photo_url: string | null; source_recipe_id: string | null; author_name: string | null };
  const fromTables: FeedItem[] = [];
  for (const s of (saved.data ?? []) as unknown as { created_at: string; cook: SavedCook | SavedCook[] | null }[]) {
    const c = one(s.cook);
    if (c) fromTables.push({ key: `s-${c.id}`, source: "table", title: c.title || "A cook", image: c.photo_url, by: c.author_name, href: c.source_recipe_id ? `/recipes/${c.source_recipe_id}` : null, at: s.created_at });
  }
  const seen = new Set<string>();
  const feed = [...mine, ...household, ...fromTables]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .filter((f) => { const k = f.href ?? f.key; if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 12);

  // ── tonight (or the next planned meal) ─────────────────────────────────────
  let tonight: { title: string; image: string | null; href: string } | null = null;
  let next: { title: string; date: string; image: string | null; href: string } | null = null;
  if (validToday && today) {
    const combined = [...((ownPlansRes.data ?? []) as unknown as PlanRow[]), ...peerPlans];
    const rows = combined
      .filter((p) => p.recipe_id)
      .sort((a, b) => a.planned_date.localeCompare(b.planned_date) || Number(b.user_id === user.id) - Number(a.user_id === user.id));
    const todays = rows.filter((p) => p.planned_date === today);
    const pick = todays.find((p) => p.meal_type === "dinner" && p.user_id === user.id) ?? todays.find((p) => p.meal_type === "dinner") ?? todays[0];
    if (pick) {
      const rec = one(pick.recipes);
      tonight = { title: rec?.title || "Tonight's dinner", image: rec?.image_url ?? null, href: `/recipes/${pick.recipe_id}` };
    } else {
      const up = rows.find((p) => p.planned_date > today);
      if (up) {
        const upRec = one(up.recipes);
        next = { title: upRec?.title || "A recipe", date: up.planned_date, image: upRec?.image_url ?? null, href: `/recipes/${up.recipe_id}` };
      }
    }
  }

  // ── ranked: Beli scores first, then cooks you haven't ranked yet ───────────
  const ranked: RankedItem[] = [];
  const rankedRecipes = new Set<string>();
  for (const r of ((ratingsRes.data ?? []) as unknown as { recipe_id: string; score: number; sentiment: string; recipes: Rec | Rec[] | null }[])) {
    const rec = one(r.recipes);
    rankedRecipes.add(r.recipe_id);
    ranked.push({ key: `rk-${r.recipe_id}`, title: rec?.title || "A dish", image: rec?.image_url ?? null, score: r.score, sentiment: r.sentiment, href: `/recipes/${r.recipe_id}` });
  }
  const unrankedSeen = new Set<string>();
  for (const c of (cooks.data ?? []) as { id: string; title: string | null; photo_url: string | null; source_recipe_id: string | null }[]) {
    const k = c.source_recipe_id ?? c.id;
    if ((c.source_recipe_id && rankedRecipes.has(c.source_recipe_id)) || unrankedSeen.has(k)) continue;
    unrankedSeen.add(k);
    ranked.push({ key: `ck-${c.id}`, title: c.title || "Your cook", image: c.photo_url, score: null, sentiment: null, href: c.source_recipe_id ? `/recipes/${c.source_recipe_id}` : null });
  }

  // ── weekly cooking goal + estimated savings this week ───────────────────────
  let weeklyGoal: { target: number; cookedThisWeek: number; perCookSaved: number } | null = null;
  const target = typeof goalRow.data?.weekly_target === "number" ? goalRow.data.weekly_target : null;
  if (target && target > 0) {
    const hhSize = Math.max(1, Number(prefRow.data?.household_size) || (hhPeerIds.length > 0 ? hhPeerIds.length + 1 : 1));
    const scale = hhSize === 1 ? 1 : hhSize === 2 ? 1.75 : 2.35;
    const perCookSaved = Math.round(17.5 * scale);

    const cookDays = new Set<string>();
    for (const c of (cooks.data ?? []) as { created_at?: string | null }[]) {
      if (c.created_at && c.created_at.slice(0, 10) >= weekStartIso) cookDays.add(c.created_at.slice(0, 10));
    }
    for (const l of (logsRes.data ?? []) as { cooked_at?: string | null }[]) {
      if (l.cooked_at) cookDays.add(l.cooked_at.slice(0, 10));
    }

    weeklyGoal = { target, cookedThisWeek: cookDays.size, perCookSaved };
  }

  const imessage = {
    available: Boolean(process.env.MARCO_IMESSAGE),
    linked: (imessageRes.count ?? 0) > 0,
  };

  return NextResponse.json({
    name: profile.data?.display_name || user.email?.split("@")[0] || "You",
    recipeCount: recipes.count ?? 0,
    cookCount: cooks.count ?? 0,
    feed, tonight, next, ranked: ranked.slice(0, 12),
    peopleCount: people,
    weeklyGoal,
    imessage,
  }, { headers: { "Cache-Control": "private, max-age=10, stale-while-revalidate=30" } });
}
