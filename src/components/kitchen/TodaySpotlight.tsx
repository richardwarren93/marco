"use client";

import { memo } from "react";
import Link from "next/link";
import { BUTTER, DISPLAY, HAND, INK, LIME, MONO, PAPER, TOMATO } from "@/lib/theme";

const DISP = DISPLAY;
const SANS = "system-ui, -apple-system, sans-serif";

const safeSrc = (u: string) => {
  try {
    return encodeURI(decodeURI(u));
  } catch {
    return u.replace(/ /g, "%20");
  }
};

export interface SpotlightItem {
  kicker: string;
  kickerColor?: string;
  title: string;
  image: string | null;
  href: string;
  metaLeft: string;
  metaRight?: string;
  ctaLabel?: string;
  isTonight?: boolean;
}

export interface WeeklyGoalSummary {
  target: number;
  cookedThisWeek: number;
  perCookSaved: number;
}

function formatTodayLabel(isoDate: string): string {
  try {
    const d = new Date(`${isoDate}T12:00:00`);
    return d
      .toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })
      .toLowerCase();
  } catch {
    return "today";
  }
}

const TodaySpotlight = memo(function TodaySpotlight({
  todayISO,
  item,
  goal,
  guideAnchor,
}: {
  todayISO: string;
  item: SpotlightItem | null;
  goal?: WeeklyGoalSummary | null;
  guideAnchor?: boolean;
}) {
  const dateLabel = formatTodayLabel(todayISO);
  const savedSoFar = goal ? goal.cookedThisWeek * goal.perCookSaved : 0;
  const weeklyPotential = goal ? goal.target * goal.perCookSaved : 0;

  return (
    <section
      aria-label="Today on Marco"
      style={{
        marginTop: 14,
        borderRadius: 22,
        background: "linear-gradient(155deg, #211B16 0%, #15120F 62%, #1C1511 100%)",
        border: `2.5px solid ${INK}`,
        boxShadow: `4px 6px 0 rgba(23, 20, 16, 0.28)`,
        overflow: "hidden",
        position: "relative",
        color: PAPER,
      }}
    >
      {/* Soft warm tomato-ember glow behind top-right corner */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(circle at 88% 8%, rgba(229,70,46,0.26) 0%, rgba(232,163,61,0.08) 36%, transparent 65%)",
          pointerEvents: "none",
        }}
      />

      <div className="relative" style={{ padding: "14px 16px 15px" }}>
        {/* Top editorial metadata row — mirrors ShareSpot's "TODAY ON SHARESPOT | sunday, november 29" */}
        <div className="flex items-baseline justify-between gap-2">
          <span
            style={{
              fontFamily: MONO,
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: "0.14em",
              color: "rgba(251, 247, 238, 0.78)",
              textTransform: "uppercase",
            }}
          >
            TODAY ON MARCO
          </span>
          <span
            style={{
              fontFamily: SANS,
              fontSize: 12,
              color: "rgba(251, 247, 238, 0.56)",
            }}
          >
            {dateLabel}
          </span>
        </div>

        {/* Main spotlight row */}
        {item ? (
          <Link
            href={item.href}
            data-guide={guideAnchor ? "saved-recipe" : undefined}
            className="flex items-center gap-3.5 active:scale-[0.99] transition-transform"
            style={{ marginTop: 14, textDecoration: "none" }}
          >
            {/* Tilted vertical recipe poster */}
            <div
              className="flex-shrink-0 overflow-hidden"
              style={{
                width: 72,
                height: 92,
                borderRadius: 12,
                border: "1.5px solid rgba(251,247,238,0.24)",
                background: "#2A231E",
                transform: "rotate(-3.5deg)",
                boxShadow: "0 10px 24px rgba(0,0,0,0.45)",
              }}
            >
              {item.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={safeSrc(item.image)}
                  alt={item.title}
                  fetchPriority="high"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center" style={{ fontSize: 30 }}>
                  🍳
                </div>
              )}
            </div>

            {/* Right editorial copy */}
            <div className="min-w-0 flex-1">
              <div
                style={{
                  fontFamily: MONO,
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: "0.11em",
                  color: item.kickerColor ?? "rgba(251,247,238,0.68)",
                  textTransform: "uppercase",
                }}
              >
                {item.kicker}
              </div>

              <div
                className="line-clamp-2"
                style={{
                  fontFamily: DISP,
                  fontWeight: 700,
                  fontSize: 21,
                  lineHeight: 1.08,
                  color: PAPER,
                  marginTop: 4,
                }}
              >
                {item.title}
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1" style={{ marginTop: 6 }}>
                <span style={{ fontFamily: SANS, fontSize: 12.5, color: BUTTER, fontWeight: 600 }}>
                  {item.metaLeft}
                </span>
                {item.metaRight && (
                  <span style={{ fontFamily: SANS, fontSize: 12, color: "rgba(251,247,238,0.6)" }}>
                    · {item.metaRight}
                  </span>
                )}
              </div>

              {item.ctaLabel && (
                <span
                  className="inline-block"
                  style={{
                    marginTop: 8,
                    background: item.isTonight ? LIME : TOMATO,
                    color: item.isTonight ? INK : PAPER,
                    fontFamily: DISP,
                    fontWeight: 700,
                    fontSize: 12,
                    padding: "4px 10px",
                    borderRadius: 99,
                    border: `1.5px solid ${INK}`,
                  }}
                >
                  {item.ctaLabel}
                </span>
              )}
            </div>
          </Link>
        ) : (
          <Link
            href="/meal-plan"
            className="flex items-center justify-between gap-3 active:scale-[0.99] transition-transform"
            style={{ marginTop: 14, textDecoration: "none" }}
          >
            <div>
              <div
                style={{
                  fontFamily: MONO,
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: "0.11em",
                  color: BUTTER,
                }}
              >
                TONIGHT&apos;S DINNER
              </div>
              <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 20, color: PAPER, marginTop: 3 }}>
                What&apos;s cooking tonight?
              </div>
            </div>
            <span
              className="flex-shrink-0"
              style={{
                background: TOMATO,
                color: PAPER,
                fontFamily: DISP,
                fontWeight: 700,
                fontSize: 13,
                padding: "8px 13px",
                borderRadius: 12,
                border: `1.5px solid rgba(251,247,238,0.25)`,
              }}
            >
              Plan →
            </span>
          </Link>
        )}

        {/* Compact Weekly Cooking Goal + Money Saved ribbon inside the dark hero */}
        {goal && (
          <Link
            href="/i-cooked"
            className="flex items-center justify-between gap-2 active:opacity-85 transition-opacity"
            style={{
              marginTop: 14,
              paddingTop: 11,
              borderTop: "1px solid rgba(251, 247, 238, 0.13)",
              textDecoration: "none",
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex items-center gap-1 flex-shrink-0">
                {Array.from({ length: Math.min(goal.target, 7) }).map((_, i) => {
                  const filled = i < goal.cookedThisWeek;
                  return (
                    <span
                      key={i}
                      aria-hidden
                      className="flex items-center justify-center"
                      style={{
                        width: 17,
                        height: 17,
                        borderRadius: 99,
                        background: filled ? TOMATO : "transparent",
                        border: filled ? `1.5px solid ${PAPER}` : "1.5px dashed rgba(251,247,238,0.38)",
                        fontSize: 9,
                      }}
                    >
                      {filled ? "🍳" : ""}
                    </span>
                  );
                })}
              </div>
              <span className="truncate" style={{ fontFamily: SANS, fontSize: 12, color: "rgba(251,247,238,0.76)" }}>
                {goal.cookedThisWeek}/{goal.target} ·{" "}
                <span style={{ color: LIME, fontWeight: 600 }}>
                  {goal.cookedThisWeek > 0 ? `~$${savedSoFar} saved` : `~$${weeklyPotential}/wk`}
                </span>
              </span>
            </div>
            <span
              className="flex-shrink-0"
              style={{
                fontFamily: HAND,
                fontSize: 13.5,
                color: BUTTER,
              }}
            >
              log cook →
            </span>
          </Link>
        )}
      </div>
    </section>
  );
});

export default TodaySpotlight;
