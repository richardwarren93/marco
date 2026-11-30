"use client";

import { memo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import useSWR from "swr";
import { getDailyChallenge, type DailyChallenge } from "@/lib/entertainment";
import { PRESS, SPRING_SHEET, SPRING_STICKER } from "@/lib/motion";
import { BUTTER, CREAM_WARM, DISPLAY, HAND, INK, INK_SOFT, LIME, MONO, PAPER, TOMATO } from "@/lib/theme";

const DISP = DISPLAY;
const SANS = "system-ui, -apple-system, sans-serif";

const safeSrc = (u: string) => {
  try {
    return encodeURI(decodeURI(u));
  } catch {
    return u.replace(/ /g, "%20");
  }
};

interface DailyPlayResponse {
  challenge: DailyChallenge;
  play: { dateISO: string; pick: "left" | "right" } | null;
  streak: number;
}

const DailyCravingCard = memo(function DailyCravingCard({ todayISO }: { todayISO: string }) {
  const fallbackChallenge = getDailyChallenge(todayISO);
  const { data, mutate } = useSWR<DailyPlayResponse>(`/api/daily-play?today=${todayISO}`, {
    revalidateOnFocus: false,
    dedupingInterval: 60000,
  });

  const [localPick, setLocalPick] = useState<"left" | "right" | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);

  const challenge = data?.challenge ?? fallbackChallenge;
  const pick = localPick ?? data?.play?.pick ?? null;
  const streak = data?.streak ?? (localPick ? 1 : 0);

  async function handlePick(side: "left" | "right") {
    if (pick) return;
    setLocalPick(side);
    const nextStreak = streak > 0 ? streak : 1;
    void mutate(
      {
        challenge,
        play: { dateISO: todayISO, pick: side },
        streak: nextStreak,
      },
      { revalidate: false }
    );
    try {
      const res = await fetch("/api/daily-play", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ today: todayISO, pick: side }),
      });
      if (res.ok) {
        const updated = await res.json();
        void mutate(updated, { revalidate: false });
      }
    } catch {
      // Optimistic pick stays visible
    }
  }

  const chosen = pick === "left" ? challenge.left : pick === "right" ? challenge.right : null;
  const savedVsDelivery = chosen ? Math.max(10, chosen.takeoutCost - chosen.homeCost) : 0;

  async function handleShare() {
    if (!chosen) return;
    const url = typeof window !== "undefined" ? `${window.location.origin}/kitchen` : "https://marco-eta-lyart.vercel.app";
    const text = `Marco Daily #${challenge.dayNumber} 🍅${streak > 1 ? ` · 🔥 ${streak}d streak` : ""}\nPicked: ${chosen.title} (with ${chosen.basePct}% of Marco)\n💸 ~$${chosen.homeCost} home vs ~$${chosen.takeoutCost} delivery\n"${chosen.roast}"\nPlay today's craving → ${url}`;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: `Marco Daily #${challenge.dayNumber}`, text });
        return;
      } catch {
        // Fall through to copy
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      // ignore
    }
  }

  // Sleek 1-line collapsed ribbon when the user tucks away today's completed pick
  if (pick && chosen && collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        className="mt-3 flex w-full items-center justify-between gap-2 text-left active:scale-[0.99] transition-transform"
        style={{
          background: PAPER,
          border: `2px solid ${INK}`,
          borderRadius: 15,
          padding: "9px 12px",
          boxShadow: `2px 3px 0 ${INK}`,
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="flex-shrink-0"
            style={{
              background: LIME,
              color: INK,
              fontFamily: MONO,
              fontSize: 9.5,
              fontWeight: 700,
              padding: "2px 7px",
              borderRadius: 99,
              border: `1.5px solid ${INK}`,
            }}
          >
            DAILY #{challenge.dayNumber} ✓
          </span>
          <span className="truncate" style={{ fontFamily: DISP, fontWeight: 700, fontSize: 13.5, color: INK }}>
            {chosen.title} ({chosen.basePct}%)
          </span>
        </div>
        <span className="flex-shrink-0" style={{ fontFamily: SANS, fontSize: 11.5, color: INK_SOFT, fontWeight: 600 }}>
          Show ⌄
        </span>
      </button>
    );
  }

  return (
    <section
      aria-label="Daily Craving"
      style={{
        marginTop: 12,
        background: PAPER,
        border: `2px solid ${INK}`,
        borderRadius: 18,
        padding: "12px 12px 11px",
        boxShadow: `3px 4px 0 ${INK}`,
      }}
    >
      {/* Top strip */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span
            style={{
              background: BUTTER,
              color: INK,
              fontFamily: MONO,
              fontSize: 9.5,
              fontWeight: 700,
              letterSpacing: "0.09em",
              padding: "2px 7px",
              borderRadius: 99,
              border: `1.5px solid ${INK}`,
            }}
          >
            DAILY CRAVING #{challenge.dayNumber}
          </span>
          {streak > 0 && (
            <span style={{ fontFamily: MONO, fontSize: 10, fontWeight: 700, color: TOMATO }}>
              🔥 {streak}d
            </span>
          )}
        </div>
        {pick ? (
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            style={{ fontFamily: SANS, fontSize: 11.5, fontWeight: 600, color: INK_SOFT, background: "none", border: "none", padding: 0 }}
          >
            Hide ⌃
          </button>
        ) : (
          <span style={{ fontFamily: HAND, fontSize: 13.5, color: INK_SOFT }}>
            tap your pick
          </span>
        )}
      </div>

      {/* Prompt */}
      <div
        style={{
          fontFamily: DISP,
          fontWeight: 700,
          fontSize: 15,
          lineHeight: 1.18,
          color: INK,
          marginTop: 6,
        }}
      >
        {challenge.prompt}
      </div>

      {/* Compact 16:10 side-by-side 2-dish showdown */}
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        {(["left", "right"] as const).map((side) => {
          const item = side === "left" ? challenge.left : challenge.right;
          const isChosen = pick === side;
          const isOther = pick !== null && pick !== side;
          return (
            <motion.button
              key={side}
              type="button"
              disabled={pick !== null}
              whileTap={pick === null ? PRESS : undefined}
              transition={SPRING_STICKER}
              onClick={() => void handlePick(side)}
              className="relative overflow-hidden text-left"
              style={{
                aspectRatio: "16 / 11",
                borderRadius: 13,
                background: CREAM_WARM,
                border: `2px solid ${INK}`,
                boxShadow: isChosen ? `2px 2.5px 0 ${INK}` : "none",
                opacity: isOther ? 0.56 : 1,
                padding: 0,
                transition: "opacity 0.25s ease",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={safeSrc(item.image)}
                alt={item.title}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div
                className="absolute inset-0"
                style={{
                  background: "linear-gradient(to top, rgba(23,20,16,0.92) 0%, rgba(23,20,16,0.34) 55%, rgba(23,20,16,0.12) 100%)",
                }}
              />

              <span
                className="absolute top-1.5 left-1.5"
                style={{
                  background: pick ? (isChosen ? LIME : "rgba(251,247,238,0.92)") : "rgba(23,20,16,0.78)",
                  color: pick ? INK : BUTTER,
                  fontFamily: MONO,
                  fontSize: 9.5,
                  fontWeight: 700,
                  padding: "2px 6px",
                  borderRadius: 99,
                  border: pick ? `1.5px solid ${INK}` : "none",
                }}
              >
                {pick ? `${item.basePct}%${isChosen ? " ✓" : ""}` : `~$${item.homeCost} · ${item.cookTime}`}
              </span>

              <div className="absolute inset-x-0 bottom-0 p-2">
                <div
                  className="line-clamp-2"
                  style={{
                    fontFamily: DISP,
                    fontWeight: 700,
                    fontSize: 13,
                    lineHeight: 1.12,
                    color: PAPER,
                  }}
                >
                  {item.title}
                </div>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Animated live split bar + Marco's roast */}
      {chosen && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_SHEET}
          className="mt-2.5"
        >
          {/* Split meter */}
          <div
            className="flex h-2 w-full overflow-hidden rounded-full"
            style={{ background: "rgba(23,20,16,0.12)", border: `1px solid ${INK}` }}
          >
            <motion.div
              initial={{ width: "50%" }}
              animate={{ width: `${challenge.left.basePct}%` }}
              transition={SPRING_SHEET}
              style={{ background: pick === "left" ? LIME : "rgba(23,20,16,0.28)" }}
            />
            <motion.div
              initial={{ width: "50%" }}
              animate={{ width: `${challenge.right.basePct}%` }}
              transition={SPRING_SHEET}
              style={{ background: pick === "right" ? LIME : "rgba(23,20,16,0.18)" }}
            />
          </div>

          <div
            className="mt-2"
            style={{
              background: CREAM_WARM,
              borderRadius: 12,
              padding: "8px 10px",
              border: "1.5px solid rgba(23,20,16,0.15)",
            }}
          >
            <p style={{ fontFamily: SANS, fontSize: 12.5, lineHeight: 1.38, color: INK, margin: 0 }}>
              <strong>Marco&apos;s read:</strong> {chosen.roast}{" "}
              <span style={{ color: TOMATO, fontWeight: 700 }}>
                (Saves ~${savedVsDelivery} vs delivery)
              </span>
            </p>
            <div className="mt-2 flex items-center gap-2">
              <motion.button
                type="button"
                whileTap={PRESS}
                transition={SPRING_STICKER}
                onClick={() => void handleShare()}
                style={{
                  background: LIME,
                  color: INK,
                  fontFamily: DISP,
                  fontWeight: 700,
                  fontSize: 12,
                  padding: "5px 11px",
                  borderRadius: 99,
                  border: `1.5px solid ${INK}`,
                  boxShadow: `1.5px 2px 0 ${INK}`,
                }}
              >
                {copied ? "✓ Copied!" : "Share result"}
              </motion.button>
              <Link
                href="/duel"
                className="active:scale-95 transition-transform"
                style={{
                  background: PAPER,
                  color: INK,
                  fontFamily: DISP,
                  fontWeight: 700,
                  fontSize: 12,
                  padding: "5px 11px",
                  borderRadius: 99,
                  border: `1.5px solid ${INK}`,
                  textDecoration: "none",
                }}
              >
                ⚡ Duel a friend →
              </Link>
            </div>
          </div>
        </motion.div>
      )}
    </section>
  );
});

export default DailyCravingCard;
