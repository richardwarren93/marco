import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCommunityCatalog, scoreCachedTaste } from "@/lib/community-catalog";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createAdminClient();

  // Cached community catalog + only 2 tiny user-indexed queries in parallel.
  const [community, prefsRes, myRecipesRes] = await Promise.all([
    getCommunityCatalog(),
    admin.from("user_preferences").select("taste_profile").eq("user_id", user.id).maybeSingle(),
    admin.from("recipes").select("title").eq("user_id", user.id).limit(500),
  ]);

  if (community.length === 0) {
    return NextResponse.json(
      { trending: [] },
      { headers: { "Cache-Control": "private, max-age=60, stale-while-revalidate=300" } }
    );
  }

  const myTitles = new Set<string>();
  for (const r of myRecipesRes.data || []) {
    if (r.title) {
      myTitles.add(r.title.toLowerCase().trim().replace(/[^\w\s]/g, ""));
    }
  }

  const tasteProfile = prefsRes.data?.taste_profile as Record<string, unknown> | null;
  const cachedProfile = tasteProfile?.cached_profile as { all?: Record<string, number> } | undefined;
  const userScores = {
    sweet: (cachedProfile?.all?.sweet as number) ?? 50,
    savory: (cachedProfile?.all?.savory as number) ?? 50,
    richness: (cachedProfile?.all?.richness as number) ?? 50,
    tangy: (cachedProfile?.all?.tangy as number) ?? 50,
    spicy: (cachedProfile?.all?.spicy as number) ?? 50,
  };

  const trending = community
    .filter((r) => !myTitles.has(r.normalizedTitle))
    .map((r) => ({
      r,
      tasteMatch: scoreCachedTaste(r, userScores),
    }))
    .sort((a, b) => {
      if (b.r.userCount !== a.r.userCount) return b.r.userCount - a.r.userCount;
      if (b.tasteMatch !== a.tasteMatch) return b.tasteMatch - a.tasteMatch;
      return b.r.saveCount - a.r.saveCount;
    })
    .slice(0, 80)
    .map(({ r, tasteMatch }) => ({
      recipeId: r.recipeId,
      title: r.title,
      description: r.description,
      image_url: r.image_url,
      tags: r.tags,
      meal_type: r.meal_type,
      servings: r.servings,
      prep_time_minutes: r.prep_time_minutes,
      cook_time_minutes: r.cook_time_minutes,
      source_url: r.source_url,
      saveCount: r.saveCount,
      userCount: r.userCount,
      tasteMatch,
    }));

  // Private cache — response is personalized (excludes user's saved titles & uses taste scores).
  return NextResponse.json(
    { trending },
    { headers: { "Cache-Control": "private, max-age=60, stale-while-revalidate=300" } }
  );
}
