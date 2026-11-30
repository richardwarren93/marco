import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCommunityCatalog } from "@/lib/community-catalog";
import {
  CURATED_DISH_POOL,
  DUEL_VIBES,
  buildFallbackVerdict,
  encodeDuelToken,
  type DuelDish,
  type StoredDuel,
} from "@/lib/entertainment";

function estimateCosts(title: string, totalTime: number): { homeCost: number; takeoutCost: number } {
  const lower = title.toLowerCase();
  if (lower.includes("steak") || lower.includes("salmon") || lower.includes("shrimp") || lower.includes("lamb") || lower.includes("brisket")) {
    return { homeCost: 9, takeoutCost: 31 };
  }
  if (lower.includes("pasta") || lower.includes("noodle") || lower.includes("tofu") || lower.includes("fried rice")) {
    return { homeCost: 6, takeoutCost: 24 };
  }
  return { homeCost: totalTime <= 25 ? 7 : 8, takeoutCost: 26 };
}

const NON_MEAL_RX = /\b(coffee|espresso|latte|matcha|tea|water|lemonade|smoothie|juice|cocktail|mocktail|syrup|dressing|sauce only|frosting)\b/i;

function pickDishesForVibe(
  vibe: string,
  ownRecipes: Array<{ id: string; title: string; image_url: string | null; prep_time_minutes: number | null; cook_time_minutes: number | null; meal_type: string | null; tags: string[] | null }>,
  community: Awaited<ReturnType<typeof getCommunityCatalog>>
): DuelDish[] {
  const out: DuelDish[] = [];
  const seen = new Set<string>();

  const pushDish = (d: DuelDish) => {
    const key = d.title.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (seen.has(key) || !d.image || NON_MEAL_RX.test(d.title)) return;
    seen.add(key);
    out.push(d);
  };

  // 1. If "my-kitchen", lead with the user's own photo recipes
  if (vibe === "my-kitchen") {
    for (const r of ownRecipes) {
      if (!r.image_url) continue;
      const t = (r.prep_time_minutes ?? 0) + (r.cook_time_minutes ?? 0) || 25;
      const { homeCost, takeoutCost } = estimateCosts(r.title, t);
      pushDish({
        id: `r-${r.id.slice(0, 8)}`,
        recipeId: r.id,
        title: r.title,
        image: r.image_url,
        totalTime: t,
        mealType: r.meal_type || "dinner",
        homeCost,
        takeoutCost,
        vibeTag: (r.tags ?? []).slice(0, 2).join(" · ") || `${t}m · yours`,
      });
      if (out.length >= 5) return out;
    }
  }

  // 2. Pull matching community catalog dishes for the selected vibe
  const scoredCommunity = community
    .filter((c) => c.image_url)
    .map((c) => {
      let score = c.userCount * 2 + c.rating.average;
      if (vibe === "weeknight-fast" && c.totalTime > 0 && c.totalTime <= 30) score += 20;
      if (vibe === "cozy-cheap" && (c.isComfort || c.totalTime <= 30)) score += 18;
      if (vibe === "spicy-bold" && c.wSpicy > 0) score += 25;
      if (vibe === "impress" && (c.wRichness > 0 || c.totalTime >= 30)) score += 18;
      // Add mild randomness so every duel feels fresh
      score += Math.random() * 8;
      return { c, score };
    })
    .sort((a, b) => b.score - a.score);

  for (const { c } of scoredCommunity) {
    const t = c.totalTime > 0 ? c.totalTime : 25;
    const { homeCost, takeoutCost } = estimateCosts(c.title, t);
    pushDish({
      id: `c-${c.recipeId.slice(0, 8)}`,
      recipeId: c.recipeId,
      title: c.title,
      image: c.image_url,
      totalTime: t,
      mealType: c.meal_type || "dinner",
      homeCost,
      takeoutCost,
      vibeTag: c.tags.slice(0, 2).join(" · ") || `${t}m`,
    });
    if (out.length >= 5) return out;
  }

  // 3. Top up with curated mouth-watering visuals so every duel always has 5 crisp cards
  const shuffledCurated = [...CURATED_DISH_POOL].sort(() => Math.random() - 0.5);
  for (const d of shuffledCurated) {
    pushDish(d);
    if (out.length >= 5) break;
  }

  return out.slice(0, 5);
}

// GET /api/duel?vibe=weeknight-fast — Preview 5 dishes for the host to rapid-swipe
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const vibe = new URL(request.url).searchParams.get("vibe") || "weeknight-fast";
  const admin = createAdminClient();

  const [community, ownRes, profileRes] = await Promise.all([
    getCommunityCatalog(),
    admin
      .from("recipes")
      .select("id, title, image_url, prep_time_minutes, cook_time_minutes, meal_type, tags")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(30),
    admin.from("user_profiles").select("display_name").eq("user_id", user.id).maybeSingle(),
  ]);

  const dishes = pickDishesForVibe(vibe, ownRes.data ?? [], community);
  const hostName = profileRes.data?.display_name || user.email?.split("@")[0] || "Your friend";

  return NextResponse.json(
    { vibe, dishes, hostName },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

// POST /api/duel — Persist a completed host duel and return the shareable public link token
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const vibe = typeof body.vibe === "string" ? body.vibe : "weeknight-fast";
    const dishes: DuelDish[] = Array.isArray(body.dishes) ? body.dishes.slice(0, 5) : [];
    const picks: string[] = Array.isArray(body.picks) ? body.picks.filter((x: unknown): x is string => typeof x === "string") : [];

    if (dishes.length < 2) {
      return NextResponse.json({ error: "Need at least 2 dishes for a duel" }, { status: 400 });
    }

    const admin = createAdminClient();
    const [{ data: profile }, { data: prefs }] = await Promise.all([
      admin.from("user_profiles").select("display_name").eq("user_id", user.id).maybeSingle(),
      admin.from("user_preferences").select("taste_profile").eq("user_id", user.id).maybeSingle(),
    ]);

    const hostName = (typeof body.hostName === "string" && body.hostName.trim()) || profile?.display_name || user.email?.split("@")[0] || "Your friend";
    const vibeMeta = DUEL_VIBES.find((v) => v.id === vibe) ?? DUEL_VIBES[0];
    const duelId = randomBytes(4).toString("hex");

    const duel: StoredDuel = {
      id: duelId,
      hostId: user.id,
      hostName,
      vibe: vibeMeta.id,
      vibeLabel: `${vibeMeta.emoji} ${vibeMeta.label}`,
      dishes,
      players: [
        {
          id: user.id,
          name: hostName,
          picks,
          submittedAt: new Date().toISOString(),
        },
      ],
      createdAt: new Date().toISOString(),
    };
    duel.verdict = buildFallbackVerdict(duel);

    const tp = { ...((prefs?.taste_profile as Record<string, unknown> | null) ?? {}) };
    const existingDuels = { ...((tp.duels as Record<string, StoredDuel> | undefined) ?? {}) };
    existingDuels[duelId] = duel;

    // Keep the 12 most recent duels per user so JSONB stays lean
    const recentIds = Object.values(existingDuels)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, 12)
      .map((d) => d.id);
    const trimmedDuels: Record<string, StoredDuel> = {};
    for (const id of recentIds) trimmedDuels[id] = existingDuels[id];

    tp.duels = trimmedDuels;

    await admin
      .from("user_preferences")
      .upsert({ user_id: user.id, taste_profile: tp, updated_at: new Date().toISOString() }, { onConflict: "user_id" });

    const token = encodeDuelToken(user.id, duelId);

    return NextResponse.json({
      token,
      duel,
    });
  } catch (err) {
    console.error("Create duel error:", err);
    return NextResponse.json({ error: "Failed to create duel" }, { status: 500 });
  }
}
