"use client";

import { memo } from "react";
import Link from "next/link";
import useSWR from "swr";
import { apiFetcher } from "@/lib/hooks/use-data";
import { useDiscoverSave } from "@/components/recipes/discover/useDiscoverSave";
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

interface TwinRecipe {
  recipeId: string;
  title: string;
  image_url: string;
  meal_type: string;
  totalTime: number;
  rating: { average: number; count: number };
}

interface TasteTwin {
  id: string;
  handle: string;
  name: string;
  avatarEmoji: string;
  accent: string;
  vibe: string;
  sharedTag: string;
  matchPct: number;
  recipes: TwinRecipe[];
}

const TasteTwinsSection = memo(function TasteTwinsSection({
  compactHeader = false,
}: {
  compactHeader?: boolean;
}) {
  const { data, isLoading } = useSWR<{ twins: TasteTwin[] }>("/api/taste-twins", apiFetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 60000,
  });
  const { savedIds, savingIds, handleSave } = useDiscoverSave();
  const twins = data?.twins ?? [];

  return (
    <section aria-label="Taste Twins">
      {/* Header + Dinner Duel nudge */}
      <div className="flex items-end justify-between gap-2 mb-3">
        <div>
          {!compactHeader && (
            <div style={{ fontFamily: HAND, fontSize: 15, color: TOMATO, transform: "rotate(-1.5deg)", display: "inline-block" }}>
              people who cook like you
            </div>
          )}
          <h2 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 21, lineHeight: 1.1, color: INK, margin: 0 }}>
            Taste Twins
          </h2>
          <p style={{ fontFamily: SANS, fontSize: 12.5, color: INK_SOFT, marginTop: 2 }}>
            Cooks on Marco who share 88%+ of your exact flavor profile
          </p>
        </div>
        <Link
          href="/friends"
          className="flex-shrink-0 active:scale-95 transition-transform"
          style={{
            fontFamily: DISP,
            fontWeight: 700,
            fontSize: 12,
            color: INK,
            background: PAPER,
            border: `1.5px solid ${INK}`,
            borderRadius: 99,
            padding: "5px 10px",
            textDecoration: "none",
          }}
        >
          + Friends
        </Link>
      </div>

      {/* Zero-friction Dinner Duel invite strip */}
      <Link
        href="/duel"
        className="mb-4 flex items-center justify-between gap-3 active:scale-[0.985] transition-transform"
        style={{
          background: "linear-gradient(135deg, #211B16 0%, #15120F 100%)",
          color: PAPER,
          border: `2px solid ${INK}`,
          borderRadius: 16,
          padding: "11px 13px",
          boxShadow: `3px 4px 0 rgba(23,20,16,0.22)`,
          textDecoration: "none",
        }}
      >
        <div className="min-w-0 flex-1">
          <div style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.12em", color: LIME, fontWeight: 700 }}>
            PLAY WITH YOUR REAL PEOPLE
          </div>
          <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 15, color: PAPER, marginTop: 2 }}>
            Send a 15-sec Dinner Duel link →
          </div>
          <div style={{ fontFamily: SANS, fontSize: 11.5, color: "rgba(251,247,238,0.68)", marginTop: 1 }}>
            No signup needed — drop it in your chat and see what you match on
          </div>
        </div>
        <span
          className="flex-shrink-0 flex items-center justify-center"
          style={{
            width: 38,
            height: 38,
            borderRadius: 12,
            background: LIME,
            color: INK,
            fontSize: 18,
            border: `2px solid ${INK}`,
          }}
        >
          ⚡
        </span>
      </Link>

      {isLoading && twins.length === 0 ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-2xl"
              style={{ background: CREAM_WARM, border: `2px solid rgba(23,20,16,0.12)` }}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {twins.map((twin) => (
            <div
              key={twin.id}
              style={{
                background: PAPER,
                border: `2px solid ${INK}`,
                borderRadius: 18,
                padding: "12px",
                boxShadow: `3px 4px 0 ${INK}`,
              }}
            >
              {/* Twin profile row */}
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full"
                  style={{
                    background: twin.accent,
                    border: `2px solid ${INK}`,
                    fontSize: 19,
                  }}
                >
                  {twin.avatarEmoji}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate" style={{ fontFamily: DISP, fontWeight: 700, fontSize: 15.5, color: INK }}>
                      {twin.name}
                    </span>
                    <span
                      className="flex-shrink-0"
                      style={{
                        background: LIME,
                        color: INK,
                        fontFamily: MONO,
                        fontSize: 9.5,
                        fontWeight: 700,
                        padding: "2px 6px",
                        borderRadius: 99,
                        border: `1.5px solid ${INK}`,
                      }}
                    >
                      {twin.matchPct}% MATCH
                    </span>
                  </div>
                  <div className="truncate" style={{ fontFamily: SANS, fontSize: 12, color: INK_SOFT, marginTop: 1 }}>
                    {twin.vibe}
                  </div>
                </div>
              </div>

              {/* Twin's real saveable recipes */}
              <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                {twin.recipes.map((r) => {
                  const isRealUuid = /^[0-9a-f-]{36}$/i.test(r.recipeId);
                  const saved = savedIds.has(r.recipeId);
                  const saving = savingIds.has(r.recipeId);
                  const cardInner = (
                    <div
                      className="relative w-full overflow-hidden active:scale-[0.98] transition-transform"
                      style={{
                        aspectRatio: "4 / 4.4",
                        borderRadius: 13,
                        background: CREAM_WARM,
                        border: `1.5px solid ${INK}`,
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={safeSrc(r.image_url)}
                        alt={r.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            "linear-gradient(to top, rgba(23,20,16,0.9) 0%, rgba(23,20,16,0.42) 52%, transparent 100%)",
                        }}
                      />
                      {isRealUuid && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            void handleSave({
                              recipeId: r.recipeId,
                              title: r.title,
                              image_url: r.image_url,
                              meal_type: r.meal_type,
                            });
                          }}
                          aria-label={saved ? "Saved" : `Save ${r.title}`}
                          className="absolute top-2 right-2 z-10 flex h-7 w-7 items-center justify-center rounded-full active:scale-90 transition-transform"
                          style={{
                            background: saved ? TOMATO : PAPER,
                            color: saved ? PAPER : INK,
                            border: `1.5px solid ${INK}`,
                          }}
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2.3}>
                            <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                          </svg>
                        </button>
                      )}
                      <div className="absolute inset-x-0 bottom-0 p-2">
                        <div className="line-clamp-2" style={{ fontFamily: DISP, fontWeight: 700, fontSize: 13.5, lineHeight: 1.12, color: PAPER }}>
                          {r.title}
                        </div>
                        {(r.totalTime > 0 || r.rating.average > 0) && (
                          <div className="mt-0.5 flex items-center gap-1" style={{ fontFamily: SANS, fontSize: 10.5, color: BUTTER, fontWeight: 600 }}>
                            {r.rating.average > 0 && <span>★ {r.rating.average.toFixed(1)}</span>}
                            {r.totalTime > 0 && (
                              <span style={{ color: "rgba(251,247,238,0.8)" }}>
                                {r.rating.average > 0 ? `· ${r.totalTime}m` : `${r.totalTime}m`}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );

                  return isRealUuid ? (
                    <Link key={r.recipeId} href={`/recipes/${r.recipeId}`} style={{ textDecoration: "none" }}>
                      {cardInner}
                    </Link>
                  ) : (
                    <Link key={r.recipeId} href="/discover" style={{ textDecoration: "none" }}>
                      {cardInner}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
});

export default TasteTwinsSection;
