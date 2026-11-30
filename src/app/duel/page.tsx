"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DUEL_VIBES, type DuelDish } from "@/lib/entertainment";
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

type Stage = "vibe" | "swipe" | "share";

export default function DinnerDuelCreatePage() {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("vibe");
  const [vibe, setVibe] = useState<string>("weeknight-fast");
  const [dishes, setDishes] = useState<DuelDish[]>([]);
  const [hostName, setHostName] = useState<string>("You");
  const [idx, setIdx] = useState(0);
  const [picks, setPicks] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function startVibe(vibeId: string) {
    setVibe(vibeId);
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/duel?vibe=${encodeURIComponent(vibeId)}`);
      if (res.status === 401) {
        router.push("/auth/login");
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load dishes");
      setDishes(data.dishes ?? []);
      setHostName(data.hostName || "You");
      setIdx(0);
      setPicks([]);
      setStage("swipe");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load dishes.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSwipe(like: boolean) {
    const current = dishes[idx];
    if (!current || saving) return;
    const nextPicks = like ? [...picks, current.id] : picks;
    setPicks(nextPicks);

    if (idx + 1 < dishes.length) {
      setIdx(idx + 1);
      return;
    }

    // Finished all 5 cards — save duel & get shareable public link
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/duel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vibe, dishes, picks: nextPicks, hostName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save duel");
      setToken(data.token);
      setStage("share");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save duel.");
    } finally {
      setSaving(false);
    }
  }

  const shareUrl =
    token && typeof window !== "undefined" ? `${window.location.origin}/duel/${token}` : "";

  async function handleShare() {
    if (!shareUrl) return;
    const text = `15-sec Dinner Duel on Marco 🍅 — swipe these 5 dishes so we stop arguing about dinner & save ~$50 vs takeout:`;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "15-Sec Dinner Duel", text, url: shareUrl });
        return;
      } catch {
        // User cancelled or unsupported — fall through to copy
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${shareUrl}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      // ignore
    }
  }

  const currentDish = dishes[idx];
  const pickedDishes = dishes.filter((d) => picks.includes(d.id));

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
        style={{ paddingTop: "calc(env(safe-area-inset-top,0px) + 16px)", paddingBottom: 36 }}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between">
          <Link
            href="/kitchen"
            className="flex items-center gap-1 active:scale-95 transition-transform"
            style={{
              fontFamily: DISP,
              fontWeight: 700,
              fontSize: 14,
              color: INK,
              textDecoration: "none",
              background: PAPER,
              border: `2px solid ${INK}`,
              borderRadius: 99,
              padding: "6px 12px",
              boxShadow: `2px 2px 0 ${INK}`,
            }}
          >
            ← Kitchen
          </Link>
          <span
            style={{
              fontFamily: MONO,
              fontSize: 10.5,
              fontWeight: 700,
              letterSpacing: "0.12em",
              color: INK_SOFT,
              textTransform: "uppercase",
            }}
          >
            15-SEC DINNER DUEL
          </span>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 p-3 text-sm"
            style={{ background: "#FFF1EE", border: `2px solid ${TOMATO}`, borderRadius: 12, color: INK }}
          >
            {error}
          </div>
        )}

        {/* ── STAGE 1: PICK VIBE ──────────────────────────────────────────── */}
        {stage === "vibe" && (
          <div className="mt-6">
            <div style={{ fontFamily: HAND, fontSize: 18, color: TOMATO, transform: "rotate(-1.5deg)", display: "inline-block" }}>
              settle dinner in 15 seconds
            </div>
            <h1
              style={{
                fontFamily: DISP,
                fontWeight: 700,
                fontSize: 30,
                lineHeight: 1.08,
                color: INK,
                marginTop: 4,
              }}
            >
              Pick tonight&apos;s vibe
            </h1>
            <p style={{ fontFamily: SANS, fontSize: 14, color: INK_SOFT, marginTop: 8, lineHeight: 1.45 }}>
              Swipe 5 dishes, drop the link in your chat — your partner or friends vote without needing an account, and Marco calls the winner.
            </p>

            <div className="mt-5 flex flex-col gap-3">
              {DUEL_VIBES.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  disabled={loading}
                  onClick={() => void startVibe(v.id)}
                  className="flex items-center gap-3.5 text-left active:scale-[0.98] transition-transform"
                  style={{
                    background: PAPER,
                    border: `2.5px solid ${INK}`,
                    borderRadius: 18,
                    padding: "14px 16px",
                    boxShadow: `3px 4px 0 ${INK}`,
                  }}
                >
                  <span
                    className="flex items-center justify-center flex-shrink-0"
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 13,
                      background: v.id === "weeknight-fast" ? LIME : v.id === "cozy-cheap" ? BUTTER : CREAM_WARM,
                      border: `2px solid ${INK}`,
                      fontSize: 21,
                    }}
                  >
                    {v.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 17, color: INK }}>{v.label}</div>
                    <div style={{ fontFamily: SANS, fontSize: 12.5, color: INK_SOFT, marginTop: 2 }}>{v.blurb}</div>
                  </div>
                  <span style={{ fontFamily: DISP, fontWeight: 700, fontSize: 18, color: TOMATO }}>→</span>
                </button>
              ))}
            </div>

            {loading && (
              <div className="mt-5 text-center" style={{ fontFamily: HAND, fontSize: 17, color: TOMATO }}>
                dealing 5 mouth-watering cards...
              </div>
            )}
          </div>
        )}

        {/* ── STAGE 2: RAPID 5-CARD SWIPE ─────────────────────────────────── */}
        {stage === "swipe" && currentDish && (
          <div className="mt-5">
            {/* Progress pills */}
            <div className="flex items-center gap-1.5">
              {dishes.map((d, i) => (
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
                {idx + 1}/{dishes.length}
              </span>
            </div>

            {/* Dish Card */}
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
                {/* Savings sticker */}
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
                    boxShadow: `2px 2px 0 ${INK}`,
                    transform: "rotate(-2.5deg)",
                  }}
                >
                  save ~${Math.max(10, currentDish.takeoutCost - currentDish.homeCost)} vs takeout
                </span>
                <span
                  className="absolute top-3 right-3"
                  style={{
                    background: "rgba(23,20,16,0.82)",
                    color: PAPER,
                    fontFamily: MONO,
                    fontSize: 11,
                    fontWeight: 700,
                    padding: "4px 9px",
                    borderRadius: 99,
                  }}
                >
                  {currentDish.totalTime} MIN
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
                  <div className="mt-1.5 flex items-center gap-2" style={{ fontFamily: SANS, fontSize: 13, color: BUTTER, fontWeight: 600 }}>
                    <span>~${currentDish.homeCost} home</span>
                    <span style={{ color: "rgba(251,247,238,0.6)" }}>vs ~${currentDish.takeoutCost} delivery</span>
                    <span style={{ color: "rgba(251,247,238,0.75)" }}>· {currentDish.vibeTag}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Tactile Yes/No action buttons */}
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={saving}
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
                <span>Skip</span>
              </button>
              <button
                type="button"
                disabled={saving}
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
                <span>I&apos;d eat this</span>
              </button>
            </div>
          </div>
        )}

        {/* ── STAGE 3: SHARE DUEL LINK ────────────────────────────────────── */}
        {stage === "share" && token && (
          <div className="mt-6">
            <div
              className="overflow-hidden"
              style={{
                background: "linear-gradient(155deg, #211B16 0%, #15120F 65%, #1E1611 100%)",
                color: PAPER,
                border: `2.5px solid ${INK}`,
                borderRadius: 24,
                padding: "22px 18px",
                boxShadow: `5px 6px 0 rgba(23,20,16,0.3)`,
              }}
            >
              <div style={{ fontFamily: MONO, fontSize: 10.5, letterSpacing: "0.14em", color: LIME, fontWeight: 700 }}>
                DUEL READY · NO APP NEEDED TO PLAY
              </div>
              <h1 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 27, lineHeight: 1.1, marginTop: 6 }}>
                Drop this link in your chat
              </h1>
              <p style={{ fontFamily: SANS, fontSize: 13.5, color: "rgba(251,247,238,0.72)", marginTop: 8, lineHeight: 1.45 }}>
                Your partner or friends swipe the same 5 dishes in 15 seconds — Marco reveals your match %, roasts your picks, and crowns dinner.
              </p>

              {/* Host's picks preview */}
              <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1">
                {(pickedDishes.length > 0 ? pickedDishes : dishes.slice(0, 3)).map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center gap-2 flex-shrink-0"
                    style={{
                      background: "rgba(251,247,238,0.09)",
                      border: "1px solid rgba(251,247,238,0.18)",
                      borderRadius: 12,
                      padding: "5px 9px 5px 5px",
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={safeSrc(d.image)}
                      alt={d.title}
                      referrerPolicy="no-referrer"
                      style={{ width: 28, height: 28, borderRadius: 8, objectFit: "cover" }}
                    />
                    <span style={{ fontFamily: SANS, fontSize: 12, fontWeight: 600, color: PAPER }}>
                      {d.title}
                    </span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => void handleShare()}
                className="mt-5 w-full active:scale-[0.98] transition-transform"
                style={{
                  minHeight: 52,
                  background: LIME,
                  color: INK,
                  fontFamily: DISP,
                  fontWeight: 700,
                  fontSize: 17,
                  border: `2px solid ${INK}`,
                  borderRadius: 16,
                  boxShadow: `3px 3px 0 ${INK}`,
                }}
              >
                {copied ? "✓ Link copied — paste in your chat!" : "⚡ Share Duel Link"}
              </button>

              <Link
                href={`/duel/${token}`}
                className="mt-3 flex items-center justify-center w-full active:scale-[0.98] transition-transform"
                style={{
                  minHeight: 44,
                  background: "rgba(251,247,238,0.1)",
                  color: PAPER,
                  fontFamily: DISP,
                  fontWeight: 700,
                  fontSize: 14.5,
                  border: "1.5px solid rgba(251,247,238,0.22)",
                  borderRadius: 14,
                  textDecoration: "none",
                }}
              >
                View live match board →
              </Link>
            </div>

            <button
              type="button"
              onClick={() => setStage("vibe")}
              className="mt-4 w-full text-center"
              style={{ fontFamily: DISP, fontWeight: 700, fontSize: 14, color: INK_SOFT, background: "none", border: "none" }}
            >
              Start a different vibe
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
