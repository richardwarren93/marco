import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildKitchenPersona } from "@/lib/entertainment";

// Auto-generated Kitchen Receipt & Taste Aura — turns passive utility exhaust
// (saved recipes, cooks, weekly goal, taste profile) into a screenshot-ready,
// shareable identity artifact with zero manual photo posting required.

interface ReceiptCache {
  roast: string;
  computedAt: string;
}

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createAdminClient();
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();

  const [profileRes, prefsRes, recipesRes, logsRes, cooksRes, goalRes] = await Promise.all([
    admin.from("user_profiles").select("display_name, friend_code").eq("user_id", user.id).maybeSingle(),
    admin.from("user_preferences").select("taste_profile, household_size").eq("user_id", user.id).maybeSingle(),
    admin.from("recipes").select("id, title, tags, meal_type, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50),
    admin.from("cooking_logs").select("cooked_at").eq("user_id", user.id).gte("cooked_at", weekAgo),
    admin.from("cooks").select("id, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50),
    admin.from("cooking_goals").select("weekly_target").eq("user_id", user.id).maybeSingle(),
  ]);

  const name = profileRes.data?.display_name || user.email?.split("@")[0] || "Chef";
  const tp = (prefsRes.data?.taste_profile as Record<string, unknown> | null) ?? {};
  const cachedProfile = tp.cached_profile as {
    all?: Record<string, number>;
    cuisines?: { label: string; flag: string }[];
    chef?: { name: string };
  } | undefined;

  const scores = {
    sweet: Number(cachedProfile?.all?.sweet ?? 48),
    savory: Number(cachedProfile?.all?.savory ?? 78),
    richness: Number(cachedProfile?.all?.richness ?? 66),
    tangy: Number(cachedProfile?.all?.tangy ?? 54),
    spicy: Number(cachedProfile?.all?.spicy ?? 72),
  };

  const recipes = recipesRes.data ?? [];
  const topCuisine = cachedProfile?.cuisines?.[0]?.label ?? "Global";
  const spiritChef = cachedProfile?.chef?.name ?? "Kenji López-Alt";
  const persona = buildKitchenPersona(scores, topCuisine);

  const hhSize = Math.max(1, Number(prefsRes.data?.household_size) || 1);
  const scale = hhSize === 1 ? 1 : hhSize === 2 ? 1.75 : 2.35;
  const perCookSaved = Math.round(17.5 * scale);
  const weeklyTarget = typeof goalRes.data?.weekly_target === "number" && goalRes.data.weekly_target > 0 ? goalRes.data.weekly_target : 4;

  const cookDays = new Set<string>();
  for (const l of logsRes.data ?? []) {
    if (l.cooked_at) cookDays.add(l.cooked_at.slice(0, 10));
  }
  for (const c of cooksRes.data ?? []) {
    if (c.created_at && c.created_at >= weekAgo) cookDays.add(c.created_at.slice(0, 10));
  }
  const cooksThisWeek = cookDays.size;
  const totalCooks = Math.max(cooksThisWeek, (cooksRes.data ?? []).length);
  const savedThisWeek = cooksThisWeek * perCookSaved;
  const projectedAnnual = weeklyTarget * perCookSaved * 52;

  const topFlavors = Object.entries(scores)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3)
    .map(([axis, pct]) => ({ axis, pct }));

  const signatureDishes = recipes.slice(0, 3).map((r) => r.title).filter(Boolean);

  // Use cached 24h AI roast if fresh, else generate once with Claude Haiku
  const cachedRoast = tp.receipt_cache as ReceiptCache | undefined;
  let aiRead =
    cachedRoast?.roast && Date.now() - Date.parse(cachedRoast.computedAt) < 24 * 3600 * 1000
      ? cachedRoast.roast
      : "";

  if (!aiRead && process.env.ANTHROPIC_API_KEY) {
    try {
      const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
      const msg = await Promise.race([
        anthropic.messages.create({
          model: "claude-haiku-4-5-20251001",
          max_tokens: 75,
          messages: [
            {
              role: "user",
              content: `You are Marco, a sharp, affectionate food friend. Write ONE witty, flattering, Spotify-Wrapped-style sentence (max 22 words) summarizing ${name}'s cooking identity. Persona: "${persona.title}". Recent saves: ${signatureDishes.join(", ") || "comfort weeknights"}. Top flavor: ${topFlavors[0]?.axis}. Saves ~$${perCookSaved} every time they cook instead of ordering in. No quotes, no hashtags.`,
            },
          ],
        }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
      ]);
      if (msg && "content" in msg && msg.content[0]?.type === "text") {
        aiRead = msg.content[0].text.trim();
        // Fire-and-forget cache write
        void admin
          .from("user_preferences")
          .upsert(
            {
              user_id: user.id,
              taste_profile: {
                ...tp,
                receipt_cache: { roast: aiRead, computedAt: new Date().toISOString() },
              },
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id" }
          );
      }
    } catch {
      // Fallback below
    }
  }

  if (!aiRead) {
    aiRead = signatureDishes.length
      ? `${persona.aura} — especially with ${signatureDishes[0]} on deck and ~$${perCookSaved} saved per cook.`
      : `${persona.aura} — on pace to keep ~$${projectedAnnual.toLocaleString()}/yr out of delivery apps.`;
  }

  return NextResponse.json(
    {
      name,
      friendCode: profileRes.data?.friend_code ?? null,
      persona,
      aiRead,
      spiritChef,
      topCuisine,
      topFlavors,
      signatureDishes,
      stats: {
        recipesSaved: recipes.length,
        cooksThisWeek,
        weeklyTarget,
        totalCooks,
        perCookSaved,
        savedThisWeek,
        projectedAnnual,
      },
      generatedAt: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "private, max-age=60, stale-while-revalidate=120" } }
  );
}
