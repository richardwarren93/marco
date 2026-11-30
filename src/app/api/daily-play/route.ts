import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDailyChallenge } from "@/lib/entertainment";

interface DailyPlayRecord {
  dateISO: string;
  pick: "left" | "right";
  markupPick?: "cook" | "order";
}

interface DailyPlayState {
  streak: number;
  lastDate: string | null;
  history: Record<string, DailyPlayRecord>;
}

const DATE_RX = /^\d{4}-\d{2}-\d{2}$/;

function todayISO(req?: Request): string {
  if (req) {
    const d = new URL(req.url).searchParams.get("today");
    if (d && DATE_RX.test(d)) return d;
  }
  return new Date().toISOString().slice(0, 10);
}

function yesterdayOf(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export async function GET(request: Request) {
  const date = todayISO(request);
  const challenge = getDailyChallenge(date);

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { challenge, play: null, streak: 0 },
      { headers: { "Cache-Control": "private, max-age=30" } }
    );
  }

  const admin = createAdminClient();
  const { data: prefs } = await admin
    .from("user_preferences")
    .select("taste_profile")
    .eq("user_id", user.id)
    .maybeSingle();

  const tp = (prefs?.taste_profile as Record<string, unknown> | null) ?? {};
  const state = (tp.daily_play as DailyPlayState | undefined) ?? { streak: 0, lastDate: null, history: {} };
  const play = state.history?.[date] ?? null;

  return NextResponse.json(
    {
      challenge,
      play,
      streak: state.streak ?? 0,
    },
    { headers: { "Cache-Control": "private, max-age=15" } }
  );
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const date = typeof body.today === "string" && DATE_RX.test(body.today) ? body.today : todayISO();
    const pick = body.pick === "left" || body.pick === "right" ? body.pick : null;
    const markupPick = body.markupPick === "cook" || body.markupPick === "order" ? body.markupPick : undefined;

    if (!pick) {
      return NextResponse.json({ error: "pick must be left or right" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: prefs } = await admin
      .from("user_preferences")
      .select("taste_profile")
      .eq("user_id", user.id)
      .maybeSingle();

    const tp = { ...((prefs?.taste_profile as Record<string, unknown> | null) ?? {}) };
    const prev = (tp.daily_play as DailyPlayState | undefined) ?? { streak: 0, lastDate: null, history: {} };
    const history = { ...(prev.history ?? {}) };

    const alreadyPlayedToday = Boolean(history[date]);
    let streak = prev.streak ?? 0;
    if (!alreadyPlayedToday) {
      const yest = yesterdayOf(date);
      streak = prev.lastDate === yest ? streak + 1 : 1;
    }

    const record: DailyPlayRecord = {
      dateISO: date,
      pick,
      ...(markupPick ? { markupPick } : history[date]?.markupPick ? { markupPick: history[date].markupPick } : {}),
    };
    history[date] = record;

    // Keep last 14 days so JSONB stays tiny
    const keys = Object.keys(history).sort().slice(-14);
    const trimmedHistory: Record<string, DailyPlayRecord> = {};
    for (const k of keys) trimmedHistory[k] = history[k];

    tp.daily_play = {
      streak,
      lastDate: date,
      history: trimmedHistory,
    };

    await admin
      .from("user_preferences")
      .upsert({ user_id: user.id, taste_profile: tp, updated_at: new Date().toISOString() }, { onConflict: "user_id" });

    return NextResponse.json({
      challenge: getDailyChallenge(date),
      play: record,
      streak,
    });
  } catch (err) {
    console.error("Daily play POST error:", err);
    return NextResponse.json({ error: "Could not save daily pick" }, { status: 500 });
  }
}
