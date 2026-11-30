import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getCommunityCatalog,
  scoreCachedTaste,
  type CachedCommunityRecipe,
  type DietaryKey,
} from "@/lib/community-catalog";

/**
 * Discover catalog. Uses the shared server-cached community catalog
 * (getCommunityCatalog), excludes the user's own saves, applies cheap
 * pre-computed taste + tag boosts, and returns:
 *
 *   - recommended    heuristic personal picks (taste match + tag overlap)
 *   - trending       most-saved across the community
 *   - categories     fixed browse buckets with live counts
 *   - results        the filtered list when q / filters are active (else null)
 *   - total          full catalog size
 *   - totalFiltered  size of the filtered list (drives "Show N recipes")
 */

const CATEGORIES: { key: string; label: string; match: (r: CachedCommunityRecipe) => boolean }[] = [
  { key: "quick", label: "Quick & Easy", match: (r) => r.totalTime > 0 && r.totalTime <= 30 },
  { key: "dinner", label: "Dinner", match: (r) => r.meal_type === "dinner" },
  { key: "vegetarian", label: "Vegetarian", match: (r) => r.dietary.vegetarian },
  { key: "comfort", label: "Comfort Food", match: (r) => r.isComfort },
  { key: "low_carb", label: "Low Carb", match: (r) => r.dietary.low_carb },
  { key: "breakfast", label: "Breakfast", match: (r) => r.meal_type === "breakfast" },
  { key: "dessert", label: "Sweets", match: (r) => r.isDessert },
];

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createAdminClient();
  const sp = request.nextUrl.searchParams;
  const q = (sp.get("q") ?? "").trim().toLowerCase();
  const mealTypes = (sp.get("meal_type") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const dietary = (sp.get("dietary") ?? "").split(",").map((s) => s.trim()).filter(Boolean) as DietaryKey[];
  const maxTime = Number(sp.get("max_time")) || 0;
  const category = (sp.get("category") ?? "").trim();

  // Cached community catalog + only 2 tiny user-indexed queries in parallel.
  const [community, prefsRes, myRecipesRes] = await Promise.all([
    getCommunityCatalog(),
    admin.from("user_preferences").select("taste_profile").eq("user_id", user.id).maybeSingle(),
    admin.from("recipes").select("title, tags, meal_type").eq("user_id", user.id).limit(500),
  ]);

  if (community.length === 0) {
    return NextResponse.json(
      { total: 0, totalFiltered: 0, recommended: [], trending: [], categories: [], results: null },
      { headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=120" } }
    );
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

  const myTitles = new Set<string>();
  const tagFreq = new Map<string, number>();
  const mealFreq = new Map<string, number>();
  for (const r of myRecipesRes.data ?? []) {
    if (r.title) myTitles.add(r.title.toLowerCase().trim().replace(/[^\w\s]/g, ""));
    for (const t of (r.tags as string[] | null) ?? []) {
      const k = t.toLowerCase().trim();
      if (k) tagFreq.set(k, (tagFreq.get(k) ?? 0) + 1);
    }
    if (r.meal_type) mealFreq.set(r.meal_type, (mealFreq.get(r.meal_type) ?? 0) + 1);
  }
  const maxMeal = Math.max(1, ...mealFreq.values());

  // Score personalized recommendations in one fast pass + count categories simultaneously.
  const catCounts = new Int32Array(CATEGORIES.length);
  const scored: { item: CachedCommunityRecipe; tasteMatch: number; recommendScore: number }[] = [];

  for (let i = 0; i < community.length; i++) {
    const item = community[i];
    if (myTitles.has(item.normalizedTitle)) continue;

    const tasteMatch = scoreCachedTaste(item, userScores);
    let tagBoost = 0;
    for (let j = 0; j < item.tagsLower.length; j++) {
      const f = tagFreq.get(item.tagsLower[j]);
      if (f) tagBoost += Math.min(f, 5);
    }
    const mealBoost = ((mealFreq.get(item.meal_type) ?? 0) / maxMeal) * 20;
    scored.push({ item, tasteMatch, recommendScore: tasteMatch + tagBoost * 4 + mealBoost });

    for (let c = 0; c < CATEGORIES.length; c++) {
      if (CATEGORIES[c].match(item)) catCounts[c]++;
    }
  }

  const categories = CATEGORIES.map((c, idx) => ({
    key: c.key,
    label: c.label,
    count: catCounts[idx],
  })).filter((c) => c.count > 0);

  const hasFilters = !!(q || mealTypes.length || dietary.length || maxTime || category);
  let filtered = scored;
  if (q) {
    filtered = filtered.filter((s) => s.item.searchTextLower.includes(q) || s.item.titleLower.includes(q));
  }
  if (mealTypes.length) {
    filtered = filtered.filter((s) => mealTypes.includes(s.item.meal_type));
  }
  if (dietary.length) {
    filtered = filtered.filter((s) => dietary.every((d) => s.item.dietary[d]));
  }
  if (maxTime > 0) {
    filtered = filtered.filter((s) => s.item.totalTime > 0 && s.item.totalTime <= maxTime);
  }
  if (category) {
    const cat = CATEGORIES.find((c) => c.key === category);
    if (cat) filtered = filtered.filter((s) => cat.match(s.item));
  }

  const strip = (s: { item: CachedCommunityRecipe }) => ({
    recipeId: s.item.recipeId,
    title: s.item.title,
    image_url: s.item.image_url,
    tags: s.item.tags,
    meal_type: s.item.meal_type,
    prep_time_minutes: s.item.prep_time_minutes,
    cook_time_minutes: s.item.cook_time_minutes,
    totalTime: s.item.totalTime,
    saveCount: s.item.saveCount,
    userCount: s.item.userCount,
    rating: s.item.rating,
  });

  const recommended = [...scored]
    .sort((a, b) => b.recommendScore - a.recommendScore || b.item.userCount - a.item.userCount)
    .slice(0, 12)
    .map(strip);

  const trending = [...scored]
    .sort((a, b) => b.item.userCount - a.item.userCount || b.item.saveCount - a.item.saveCount || b.tasteMatch - a.tasteMatch)
    .slice(0, 12)
    .map(strip);

  const results = hasFilters
    ? [...filtered]
        .sort((a, b) => b.item.userCount - a.item.userCount || b.item.rating.average - a.item.rating.average || b.item.saveCount - a.item.saveCount)
        .slice(0, 60)
        .map(strip)
    : null;

  return NextResponse.json(
    {
      total: scored.length,
      totalFiltered: filtered.length,
      recommended,
      trending,
      categories,
      results,
    },
    { headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=120" } }
  );
}
