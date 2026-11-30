import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  buildFallbackVerdict,
  computeDuelResults,
  decodeDuelToken,
  type StoredDuel,
} from "@/lib/entertainment";

// Public multiplayer endpoint — zero login required so friends opening a duel
// link from iMessage / WhatsApp can vote and see the live match immediately.

async function generateAIVerdict(duel: StoredDuel): Promise<string> {
  const fallback = buildFallbackVerdict(duel);
  if (!process.env.ANTHROPIC_API_KEY || duel.players.length < 2) return fallback;

  try {
    const { winner, compatibilityPct, groupSavings } = computeDuelResults(duel);
    if (!winner) return fallback;

    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const summary = duel.players
      .map((p) => {
        const pickedTitles = duel.dishes.filter((d) => p.picks.includes(d.id)).map((d) => d.title);
        return `${p.name} picked: ${pickedTitles.length ? pickedTitles.join(", ") : "nothing (picky!)"}`;
      })
      .join("\n");

    const msg = await Promise.race([
      anthropic.messages.create({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 90,
        messages: [
          {
            role: "user",
            content: `You are Marco, a witty food-obsessed friend. Write ONE punchy, playful, screenshot-worthy sentence (max 24 words) reacting to this Dinner Duel result. Name the players, declare the winning dish ("${winner.dish.title}"), and sneak in that cooking it saves ~$${groupSavings} vs takeout. No hashtags, no quotes.\n\nCompatibility: ${compatibilityPct}%\n${summary}`,
          },
        ],
      }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 2800)),
    ]);

    if (msg && "content" in msg && msg.content[0]?.type === "text") {
      const text = msg.content[0].text.trim();
      if (text.length >= 12 && text.length <= 220) return text;
    }
  } catch {
    // Fall back gracefully — never block the reveal
  }
  return fallback;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const parsed = decodeDuelToken(token);
  if (!parsed) {
    return NextResponse.json({ error: "Invalid duel link." }, { status: 404 });
  }

  const admin = createAdminClient();
  const { data: prefs } = await admin
    .from("user_preferences")
    .select("taste_profile")
    .eq("user_id", parsed.hostId)
    .maybeSingle();

  const tp = (prefs?.taste_profile as Record<string, unknown> | null) ?? {};
  const duels = (tp.duels as Record<string, StoredDuel> | undefined) ?? {};
  const duel = duels[parsed.duelId];

  if (!duel) {
    return NextResponse.json({ error: "This Dinner Duel has expired or couldn't be found." }, { status: 404 });
  }

  const results = computeDuelResults(duel);
  return NextResponse.json(
    { duel, results },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const parsed = decodeDuelToken(token);
  if (!parsed) {
    return NextResponse.json({ error: "Invalid duel link." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const rawName = typeof body.name === "string" ? body.name.trim().slice(0, 28) : "";
    const playerName = rawName || "Guest";
    const picks: string[] = Array.isArray(body.picks)
      ? body.picks.filter((x: unknown): x is string => typeof x === "string")
      : [];

    const admin = createAdminClient();
    const { data: prefs } = await admin
      .from("user_preferences")
      .select("taste_profile")
      .eq("user_id", parsed.hostId)
      .maybeSingle();

    const tp = { ...((prefs?.taste_profile as Record<string, unknown> | null) ?? {}) };
    const duels = { ...((tp.duels as Record<string, StoredDuel> | undefined) ?? {}) };
    const duel = duels[parsed.duelId];

    if (!duel) {
      return NextResponse.json({ error: "This Dinner Duel couldn't be found." }, { status: 404 });
    }

    const validIds = new Set(duel.dishes.map((d) => d.id));
    const cleanPicks = [...new Set(picks.filter((id) => validIds.has(id)))];

    // Replace existing vote if same name submits again, otherwise append (cap at 8 players)
    const players = [...duel.players];
    const existingIdx = players.findIndex((p) => p.name.toLowerCase() === playerName.toLowerCase());
    const entry = {
      id: `p-${Date.now().toString(36)}`,
      name: playerName,
      picks: cleanPicks,
      submittedAt: new Date().toISOString(),
    };
    if (existingIdx >= 0) {
      players[existingIdx] = { ...players[existingIdx], picks: cleanPicks, submittedAt: entry.submittedAt };
    } else if (players.length < 8) {
      players.push(entry);
    }

    const updated: StoredDuel = {
      ...duel,
      players,
    };
    updated.verdict = await generateAIVerdict(updated);

    duels[parsed.duelId] = updated;
    tp.duels = duels;

    await admin
      .from("user_preferences")
      .update({ taste_profile: tp, updated_at: new Date().toISOString() })
      .eq("user_id", parsed.hostId);

    return NextResponse.json({
      duel: updated,
      results: computeDuelResults(updated),
    });
  } catch (err) {
    console.error("Submit duel vote error:", err);
    return NextResponse.json({ error: "Could not submit votes." }, { status: 500 });
  }
}
