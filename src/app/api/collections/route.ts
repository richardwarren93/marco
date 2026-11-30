import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const admin = createAdminClient();

    // Single query: get all collections
    const { data: cols, error } = await admin
      .from("collections")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) throw error;

    if (!cols || cols.length === 0) {
      return NextResponse.json({ collections: [], recipe_ids: [] }, {
        headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=60" },
      });
    }

    // Single bulk query computes counts, preview images, AND distinct recipe IDs
    // (previously ran 2 overlapping collection_recipes scans + a 3rd via /api/collections/recipe-ids).
    const colIds = cols.map((c) => c.id);

    const { data: rows } = await admin
      .from("collection_recipes")
      .select("collection_id, recipe_id, recipe:recipes(image_url)")
      .in("collection_id", colIds)
      .order("added_at", { ascending: false });

    const countMap = new Map<string, number>();
    const previewMap = new Map<string, string[]>();
    const recipeIdSet = new Set<string>();

    for (const row of rows || []) {
      const colId = row.collection_id;
      countMap.set(colId, (countMap.get(colId) || 0) + 1);
      if (row.recipe_id) recipeIdSet.add(row.recipe_id);

      const images = previewMap.get(colId) || [];
      if (images.length < 4) {
        const recipe = row.recipe as unknown as { image_url: string | null } | null;
        const imgUrl = recipe?.image_url;
        if (imgUrl) {
          images.push(imgUrl);
          previewMap.set(colId, images);
        }
      }
    }

    const withCountsAndPreviews = cols.map((col) => ({
      ...col,
      recipe_count: countMap.get(col.id) || 0,
      preview_images: previewMap.get(col.id) || [],
    }));

    return NextResponse.json(
      { collections: withCountsAndPreviews, recipe_ids: [...recipeIdSet] },
      { headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=60" } }
    );
  } catch (error) {
    console.error("Fetch collections error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to fetch collections" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const admin = createAdminClient();

    const { error, data } = await admin
      .from("collections")
      .insert({
        user_id: user.id,
        name: body.name,
        description: body.description || null,
      })
      .select()
      .single();

    if (error) {
      console.error("Supabase collection insert error:", JSON.stringify(error));
      throw new Error(error.message || error.code || "Supabase insert failed");
    }
    return NextResponse.json({ collection: data });
  } catch (error) {
    console.error("Create collection error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create collection" },
      { status: 500 }
    );
  }
}
