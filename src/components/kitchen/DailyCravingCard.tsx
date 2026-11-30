"use client";

import { memo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { getDailyChallenge, type DailyChallenge } from "@/lib/entertainment";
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
  // Instant deterministic fallback so the card renders with zero skeleton flash
  const fallbackChallenge = getDailyChallenge(todayISO);
  const { data, mutate } = useSWR<DailyPlayResponse>(`/api/daily-play?today=${todayISO}`, {
    revalidateOnFocus: false,
    dedupingInterval: 60000,
  });

  const [localPick, setLocalPick] = useState<"left" | "right" | null>(null);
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

  return (
    <section
      aria-label="Daily Craving"
      style={{
        marginTop: 12,
        background: PAPER,
        border: `2px solid ${INK}`,
        borderRadius: 20,
        padding: "13px 13px 12px",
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
              letterSpacing: "0.1em",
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
        <span style={{ fontFamily: HAND, fontSize: 13.5, color: INK_SOFT }}>
          {pick ? "today's verdict" : "tap your pick"}
        </span>
      </div>

      {/* Prompt */}
      <div
        style={{
          fontFamily: DISP,
          fontWeight: 700,
          fontSize: 15.5,
          lineHeight: 1.18,
          color: INK,
          marginTop: 7,
        }}
      >
        {challenge.prompt}
      </div>

      {/* Side-by-side 2-dish showdown */}
      <div className="mt-2.5 grid grid-cols-2 gap-2.5">
        {(["left", "right"] as const).map((side) => {
          const item = side === "left" ? challenge.left : challenge.right;
          const isChosen = pick === side;
          const isOther = pick !== null && pick !== side;
          return (
            <button
              key={side}
              type="button"
              disabled={pick !== null}
              onClick={() => void handlePick(side)}
              className="relative overflow-hidden text-left active:scale-[0.97] transition-transform"
              style={{
                aspectRatio: "5 / 4",
                borderRadius: 14,
                background: CREAM_WARM,
                border: `2px solid ${INK}`,
                boxShadow: isChosen ? `2.5px 3px 0 ${INK}` : "none",
                opacity: isOther ? 0.58 : 1,
                padding: 0,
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
                  background: "linear-gradient(to top, rgba(23,20,16,0.92) 0%, rgba(23,20,16,0.35) 55%, rgba(23,20,16,0.12) 100%)",
                }}
              />

              {/* Vote split badge after picking OR price pill before picking */}
              <span
                className="absolute top-2 left-2"
                style={{
                  background: pick ? (isChosen ? LIME : "rgba(251,247,238,0.92)") : "rgba(23,20,16,0.78)",
                  color: pick ? INK : BUTTER,
                  fontFamily: MONO,
                  fontSize: 10,
                  fontWeight: 700,
                  padding: "2px 7px",
                  borderRadius: 99,
                  border: pick ? `1.5px solid ${INK}` : "none",
                }}
              >
                {pick ? `${item.basePct}%${isChosen ? " ✓" : ""}` : `~$${item.homeCost} · ${item.cookTime}`}
              </span>

              <div className="absolute inset-x-0 bottom-0 p-2.5">
                <div
                  className="line-clamp-2"
                  style={{
                    fontFamily: DISP,
                    fontWeight: 700,
                    fontSize: 13.5,
                    lineHeight: 1.12,
                    color: PAPER,
                  }}
                >
                  {item.title}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Post-vote roast + 1-tap share */}
      {chosen && (
        <div
          className="mt-2.5"
          style={{
            background: CREAM_WARM,
            borderRadius: 12,
            padding: "9px 11px",
            border: "1.5px solid rgba(23,20,16,0.16)",
          }}
        >
          <p style={{ fontFamily: SANS, fontSize: 12.5, lineHeight: 1.4, color: INK, margin: 0 }}>
            <strong>Marco&apos;s read:</strong> {chosen.roast}{" "}
            <span style={{ color: TOMATO, fontWeight: 700 }}>
              (Saves ~${savedVsDelivery} vs delivery)
            </span>
          </p>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleShare()}
              className="active:scale-95 transition-transform"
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
            </button>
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
      )}
    </section>
  );
});

export default DailyCravingCard;
