"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { DuelDish, StoredDuel } from "@/lib/entertainment";
import { BUTTER, CREAM_WARM, DISPLAY, HAND, INK, INK_SOFT, LIME, MONO, PAPER, SURFACE, TOMATO } from "@/lib/theme";

const DISP = DISPLAY;
const SANS = "system-ui, -apple-system, sans-serif";

const safeSrc = (u: string) => {
  try {
    return encodeURI(decodeURI(u));
  } catch {
    return u.replace(/ /g, "%20");
  }
};

interface DuelResults {
  ranked: Array<{ dish: DuelDish; voters: string[]; votes: number; unanimous: boolean }>;
  winner: { dish: DuelDish; voters: string[]; votes: number; unanimous: boolean } | null;
  compatibilityPct: number;
  perPersonSavings: number;
  groupSavings: number;
}

type ViewMode = "intro" | "swipe" | "results";

export default function PublicDuelPage() {
  const { token } = useParams<{ token: string }>();
  const [duel, setDuel] = useState<StoredDuel | null>(null);
  const [results, setResults] = useState<DuelResults | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<ViewMode>("intro");
  const [guestName, setGuestName] = useState("");
  const [idx, setIdx] = useState(0);
  const [picks, setPicks] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/duel/${encodeURIComponent(token)}`);
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(data.error || "Could not load this Dinner Duel.");
        } else {
          setDuel(data.duel);
          setResults(data.results);
          // If this browser already played this duel, jump straight to live results
          try {
            if (localStorage.getItem(`marco_duel_played:${token}`)) {
              setMode("results");
            }
          } catch {
            // ignore
          }
        }
      } catch {
        if (active) setError("Could not reach Marco right now.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [token]);

  async function handleSwipe(like: boolean) {
    if (!duel || submitting) return;
    const current = duel.dishes[idx];
    if (!current) return;
    const nextPicks = like ? [...picks, current.id] : picks;
    setPicks(nextPicks);

    if (idx + 1 < duel.dishes.length) {
      setIdx(idx + 1);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/duel/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: guestName.trim() || "Friend", picks: nextPicks }),
      });
      const data = await res.json();
      if (res.ok) {
        setDuel(data.duel);
        setResults(data.results);
        try { localStorage.setItem(`marco_duel_played:${token}`, "1"); } catch { /* ignore */ }
        setMode("results");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleShareResult() {
    if (!duel || !results?.winner) return;
    const url = typeof window !== "undefined" ? window.location.href : "";
    const text = `Marco Dinner Duel 🏆\n${results.compatibilityPct}% taste match → ${results.winner.dish.title}\n💸 Saves ~$${results.groupSavings} vs takeout\n"${duel.verdict || ""}"`;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Marco Dinner Duel Result", text, url });
        return;
      } catch {
        // fall back to copy
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      // ignore
    }
  }

  const currentDish = duel?.dishes[idx];

  return (
    <div
      className="min-h-[100dvh]"
      style={{
        background: SURFACE,
        backgroundImage: "radial-gradient(rgba(23,20,16,0.05) 1px, transparent 1px)",
        backgroundSize: "13px 13px",
        color: INK,
      }}
    >
      <div
        className="mx-auto w-full max-w-md px-4"
        style={{ paddingTop: "calc(env(safe-area-inset-top,0px) + 16px)", paddingBottom: 42 }}
      >
        {/* Brand header */}
        <div className="flex items-center justify-between">
          <Link
            href="/kitchen"
            style={{
              fontFamily: DISP,
              fontWeight: 700,
              fontSize: 18,
              color: INK,
              textDecoration: "none",
            }}
          >
            Marco 🍅
          </Link>
          <span
            style={{
              fontFamily: MONO,
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: "0.13em",
              color: INK_SOFT,
              textTransform: "uppercase",
            }}
          >
            DINNER DUEL
          </span>
        </div>

        {loading && (
          <div className="mt-16 text-center">
            <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-[var(--ink)] border-t-transparent" />
            <p className="mt-3" style={{ fontFamily: HAND, fontSize: 17, color: TOMATO }}>
              loading the duel...
            </p>
          </div>
        )}

        {!loading && (error || !duel) && (
          <div
            className="mt-10 p-6 text-center"
            style={{ background: PAPER, border: `2.5px solid ${INK}`, borderRadius: 20, boxShadow: `4px 5px 0 ${INK}` }}
          >
            <h1 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 22 }}>{error || "Duel not found"}</h1>
            <Link
              href="/duel"
              className="mt-4 inline-block"
              style={{
                background: TOMATO,
                color: PAPER,
                fontFamily: DISP,
                fontWeight: 700,
                fontSize: 15,
                padding: "10px 18px",
                borderRadius: 12,
                border: `2px solid ${INK}`,
                textDecoration: "none",
              }}
            >
              Start a fresh Dinner Duel →
            </Link>
          </div>
        )}

        {/* ── INTRO: CHALLENGE INVITE (ZERO LOGIN WALL) ──────────────────── */}
        {!loading && duel && mode === "intro" && (
          <div className="mt-6">
            <div
              style={{
                background: "linear-gradient(155deg, #211B16 0%, #15120F 65%, #1E1611 100%)",
                color: PAPER,
                border: `2.5px solid ${INK}`,
                borderRadius: 24,
                padding: "22px 18px",
                boxShadow: `5px 6px 0 rgba(23,20,16,0.3)`,
              }}
            >
              <div className="flex items-center justify-between">
                <span style={{ fontFamily: MONO, fontSize: 10.5, fontWeight: 700, letterSpacing: "0.13em", color: LIME }}>
                  {duel.vibeLabel}
                </span>
                <span style={{ fontFamily: SANS, fontSize: 12, color: "rgba(251,247,238,0.65)" }}>
                  {duel.players.length} {duel.players.length === 1 ? "player" : "players"} in
                </span>
              </div>

              <h1 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 28, lineHeight: 1.08, marginTop: 10 }}>
                {duel.hostName} challenged you to pick dinner
              </h1>
              <p style={{ fontFamily: SANS, fontSize: 13.5, color: "rgba(251,247,238,0.72)", marginTop: 8, lineHeight: 1.45 }}>
                5 dishes. 15 seconds. Zero signup. Swipe what you&apos;d eat and Marco reveals your match &amp; calls the winner.
              </p>

              {/* Dish photo fan */}
              <div className="mt-5 flex items-center justify-center -space-x-3">
                {duel.dishes.slice(0, 5).map((d, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={d.id}
                    src={safeSrc(d.image)}
                    alt={d.title}
                    referrerPolicy="no-referrer"
                    style={{
                      width: 62,
                      height: 76,
                      objectFit: "cover",
                      borderRadius: 12,
                      border: `2px solid ${PAPER}`,
                      transform: `rotate(${(i - 2) * 5}deg)`,
                      boxShadow: "0 8px 18px rgba(0,0,0,0.45)",
                    }}
                  />
                ))}
              </div>

              <div className="mt-6">
                <label
                  htmlFor="duel-name"
                  style={{ fontFamily: MONO, fontSize: 10.5, letterSpacing: "0.1em", color: "rgba(251,247,238,0.72)" }}
                >
                  YOUR FIRST NAME
                </label>
                <input
                  id="duel-name"
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="e.g. Sam"
                  maxLength={24}
                  className="mt-1.5 w-full"
                  style={{
                    background: PAPER,
                    color: INK,
                    fontFamily: DISP,
                    fontWeight: 700,
                    fontSize: 17,
                    padding: "12px 14px",
                    borderRadius: 14,
                    border: `2px solid ${INK}`,
                    outline: "none",
                  }}
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setIdx(0);
                  setPicks([]);
                  setMode("swipe");
                }}
                className="mt-4 w-full active:scale-[0.98] transition-transform"
                style={{
                  minHeight: 54,
                  background: LIME,
                  color: INK,
                  fontFamily: DISP,
                  fontWeight: 700,
                  fontSize: 17.5,
                  border: `2px solid ${INK}`,
                  borderRadius: 16,
                  boxShadow: `3px 3px 0 ${INK}`,
                }}
              >
                Play my 5 picks →
              </button>

              <button
                type="button"
                onClick={() => setMode("results")}
                className="mt-3 w-full text-center"
                style={{ fontFamily: SANS, fontSize: 12.5, color: "rgba(251,247,238,0.62)", background: "none", border: "none" }}
              >
                Already voted? View live scoreboard →
              </button>
            </div>
          </div>
        )}

        {/* ── SWIPE ──────────────────────────────────────────────────────── */}
        {!loading && duel && mode === "swipe" && currentDish && (
          <div className="mt-5">
            <div className="flex items-center gap-1.5">
              {duel.dishes.map((d, i) => (
                <div
                  key={d.id}
                  className="flex-1"
                  style={{
                    height: 6,
                    borderRadius: 99,
                    background: i < idx ? LIME : i === idx ? TOMATO : "rgba(23,20,16,0.14)",
                    border: i <= idx ? `1.5px solid ${INK}` : "none",
                  }}
                />
              ))}
              <span style={{ fontFamily: MONO, fontSize: 11, fontWeight: 700, color: INK_SOFT, marginLeft: 4 }}>
                {idx + 1}/{duel.dishes.length}
              </span>
            </div>

            <div
              key={currentDish.id}
              className="mt-4 overflow-hidden"
              style={{
                background: PAPER,
                border: `2.5px solid ${INK}`,
                borderRadius: 24,
                boxShadow: `5px 6px 0 ${INK}`,
              }}
            >
              <div className="relative w-full" style={{ aspectRatio: "4 / 4.2", background: CREAM_WARM }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={safeSrc(currentDish.image)}
                  alt={currentDish.title}
                  fetchPriority="high"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <span
                  className="absolute top-3 left-3"
                  style={{
                    background: LIME,
                    color: INK,
                    fontFamily: DISP,
                    fontWeight: 700,
                    fontSize: 12.5,
                    padding: "4px 10px",
                    borderRadius: 99,
                    border: `2px solid ${INK}`,
                    transform: "rotate(-2deg)",
                  }}
                >
                  save ~${Math.max(10, currentDish.takeoutCost - currentDish.homeCost)} vs takeout
                </span>
                <div
                  className="absolute inset-x-0 bottom-0"
                  style={{
                    padding: "44px 18px 16px",
                    background: "linear-gradient(to top, rgba(23,20,16,0.92) 0%, rgba(23,20,16,0.55) 55%, transparent 100%)",
                  }}
                >
                  <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 26, lineHeight: 1.08, color: PAPER }}>
                    {currentDish.title}
                  </div>
                  <div className="mt-1.5" style={{ fontFamily: SANS, fontSize: 13, color: BUTTER, fontWeight: 600 }}>
                    {currentDish.totalTime} min · ~${currentDish.homeCost} home vs ~${currentDish.takeoutCost} delivery
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSwipe(false)}
                className="flex items-center justify-center gap-2 active:scale-95 transition-transform"
                style={{
                  minHeight: 58,
                  background: PAPER,
                  color: INK,
                  fontFamily: DISP,
                  fontWeight: 700,
                  fontSize: 17,
                  border: `2.5px solid ${INK}`,
                  borderRadius: 18,
                  boxShadow: `3px 4px 0 ${INK}`,
                }}
              >
                <span>✕</span>
                <span>Pass</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSwipe(true)}
                className="flex items-center justify-center gap-2 active:scale-95 transition-transform"
                style={{
                  minHeight: 58,
                  background: TOMATO,
                  color: PAPER,
                  fontFamily: DISP,
                  fontWeight: 700,
                  fontSize: 17,
                  border: `2.5px solid ${INK}`,
                  borderRadius: 18,
                  boxShadow: `3px 4px 0 ${INK}`,
                }}
              >
                <span>🔥</span>
                <span>{submitting ? "Scoring..." : "I'd eat this"}</span>
              </button>
            </div>
          </div>
        )}

        {/* ── MATCH REVEAL / SCOREBOARD ──────────────────────────────────── */}
        {!loading && duel && results && mode === "results" && (
          <div className="mt-5">
            {results.winner && (
              <div
                className="overflow-hidden"
                style={{
                  background: "linear-gradient(155deg, #211B16 0%, #15120F 65%, #1F1510 100%)",
                  color: PAPER,
                  border: `2.5px solid ${INK}`,
                  borderRadius: 24,
                  boxShadow: `5px 6px 0 rgba(23,20,16,0.3)`,
                }}
              >
                <div className="relative w-full" style={{ height: 210 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={safeSrc(results.winner.dish.image)}
                    alt={results.winner.dish.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background: "linear-gradient(to top, #15120F 0%, rgba(21,18,15,0.45) 55%, rgba(21,18,15,0.2) 100%)",
                    }}
                  />
                  <span
                    className="absolute top-3 left-3"
                    style={{
                      background: LIME,
                      color: INK,
                      fontFamily: DISP,
                      fontWeight: 700,
                      fontSize: 13,
                      padding: "5px 11px",
                      borderRadius: 99,
                      border: `2px solid ${INK}`,
                      transform: "rotate(-2deg)",
                    }}
                  >
                    🏆 {duel.players.length >= 2 ? `${results.compatibilityPct}% TASTE MATCH` : "WAITING FOR FRIENDS"}
                  </span>
                  <div className="absolute inset-x-0 bottom-3 px-4">
                    <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.14em", color: BUTTER, fontWeight: 700 }}>
                      TONIGHT&apos;S WINNER
                    </div>
                    <h1 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 28, lineHeight: 1.08, color: PAPER }}>
                      {results.winner.dish.title}
                    </h1>
                  </div>
                </div>

                <div className="px-4 pb-5 pt-2">
                  {/* Marco's AI Verdict */}
                  <p
                    style={{
                      fontFamily: SANS,
                      fontSize: 14,
                      lineHeight: 1.45,
                      color: "rgba(251,247,238,0.9)",
                      background: "rgba(251,247,238,0.07)",
                      border: "1px solid rgba(251,247,238,0.14)",
                      borderRadius: 14,
                      padding: "11px 13px",
                    }}
                  >
                    {duel.verdict}
                  </p>

                  {/* Savings pill */}
                  <div className="mt-3 flex items-center justify-between text-xs" style={{ color: "rgba(251,247,238,0.72)" }}>
                    <span>
                      💸 Cooking this saves <strong style={{ color: LIME }}>~${results.groupSavings}</strong> vs ordering in
                    </span>
                    <span>{results.winner.dish.totalTime} min</span>
                  </div>

                  {/* Primary CTA */}
                  <div className="mt-4 flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleShareResult()}
                      className="flex-1 active:scale-95 transition-transform"
                      style={{
                        minHeight: 46,
                        background: LIME,
                        color: INK,
                        fontFamily: DISP,
                        fontWeight: 700,
                        fontSize: 15,
                        border: `2px solid ${INK}`,
                        borderRadius: 14,
                      }}
                    >
                      {copied ? "✓ Copied!" : "Share result"}
                    </button>
                    <Link
                      href={results.winner.dish.recipeId ? `/recipes/${results.winner.dish.recipeId}` : "/auth/signup"}
                      className="flex-1 flex items-center justify-center active:scale-95 transition-transform"
                      style={{
                        minHeight: 46,
                        background: TOMATO,
                        color: PAPER,
                        fontFamily: DISP,
                        fontWeight: 700,
                        fontSize: 15,
                        border: `2px solid ${INK}`,
                        borderRadius: 14,
                        textDecoration: "none",
                      }}
                    >
                      {results.winner.dish.recipeId ? "Get recipe →" : "Cook on Marco →"}
                    </Link>
                  </div>
                </div>
              </div>
            )}

            {/* Breakdown of all 5 dishes */}
            <div className="mt-5">
              <div className="flex items-baseline justify-between">
                <h2 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 18 }}>Full scoreboard</h2>
                <span style={{ fontFamily: SANS, fontSize: 12, color: INK_SOFT }}>
                  {duel.players.map((p) => p.name).join(" · ")}
                </span>
              </div>
              <div className="mt-2.5 flex flex-col gap-2.5">
                {results.ranked.map((row, i) => (
                  <div
                    key={row.dish.id}
                    className="flex items-center gap-3"
                    style={{
                      background: PAPER,
                      border: `2px solid ${INK}`,
                      borderRadius: 16,
                      padding: "8px 10px",
                      boxShadow: i === 0 ? `3px 3px 0 ${INK}` : "none",
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={safeSrc(row.dish.image)}
                      alt={row.dish.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      style={{ width: 46, height: 46, borderRadius: 11, objectFit: "cover", border: `1.5px solid ${INK}` }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate" style={{ fontFamily: DISP, fontWeight: 700, fontSize: 15, color: INK }}>
                        {i === 0 ? "🏆 " : ""}
                        {row.dish.title}
                      </div>
                      <div className="truncate" style={{ fontFamily: SANS, fontSize: 12, color: INK_SOFT }}>
                        {row.voters.length > 0 ? `Picked by ${row.voters.join(", ")}` : "No takers"}
                      </div>
                    </div>
                    <span
                      style={{
                        background: row.unanimous ? LIME : CREAM_WARM,
                        color: INK,
                        fontFamily: MONO,
                        fontSize: 11,
                        fontWeight: 700,
                        padding: "4px 8px",
                        borderRadius: 99,
                        border: `1.5px solid ${INK}`,
                      }}
                    >
                      {row.votes}/{duel.players.length}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setMode("intro")}
                style={{ fontFamily: DISP, fontWeight: 700, fontSize: 14, color: INK_SOFT, background: "none", border: "none" }}
              >
                + Add another player
              </button>
              <Link
                href="/duel"
                style={{
                  fontFamily: DISP,
                  fontWeight: 700,
                  fontSize: 14,
                  color: TOMATO,
                  textDecoration: "none",
                }}
              >
                Start your own duel →
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
