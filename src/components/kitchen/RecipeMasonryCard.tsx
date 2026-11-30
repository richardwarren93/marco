"use client";

import { memo } from "react";
import Link from "next/link";
import {
  BUTTER,
  CREAM_WARM,
  DISPLAY,
  HAND,
  INK,
  INK_SOFT,
  LAV,
  LIME,
  MUSTARD_SOFT,
  PAPER,
  TOMATO,
} from "@/lib/theme";

const DISP = DISPLAY;
const SANS = "system-ui, -apple-system, sans-serif";

const AVATAR_BG = [LIME, BUTTER, LAV, MUSTARD_SOFT];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

const safeSrc = (u: string) => {
  try {
    return encodeURI(decodeURI(u));
  } catch {
    return u.replace(/ /g, "%20");
  }
};

// Staggered organic aspect ratios — gives the 2-column masonry the exact visual
// rhythm of ShareSpot / Pinterest without rigid uniform rows.
const ASPECTS = ["4 / 5", "1 / 1", "3 / 4", "5 / 4", "4 / 5", "10 / 11"];

export interface MasonryRecipeItem {
  key: string;
  recipeId: string | null;
  title: string;
  image: string | null;
  href: string | null;
  authorName: string;
  authorAvatarUrl?: string | null;
  sourceKind: "you" | "household" | "table" | "friend" | "trending" | "recommended";
  badgeText?: string;
  metaText?: string;
  rating?: number | null;
  saveable?: {
    recipeId: string;
    title: string;
    image_url: string | null;
    meal_type: string;
  };
}

const RecipeMasonryCard = memo(function RecipeMasonryCard({
  item,
  index,
  guideAnchor,
  isSaved,
  isSaving,
  onSave,
}: {
  item: MasonryRecipeItem;
  index: number;
  guideAnchor?: boolean;
  isSaved?: boolean;
  isSaving?: boolean;
  onSave?: () => void;
}) {
  const aspect = ASPECTS[(hash(item.key) + index) % ASPECTS.length];
  const initial = (item.authorName || "M").trim().slice(0, 1).toUpperCase();
  const avatarColor = AVATAR_BG[hash(item.authorName || item.key) % AVATAR_BG.length];

  const badgeBg =
    item.sourceKind === "you"
      ? LIME
      : item.sourceKind === "household"
        ? BUTTER
        : item.sourceKind === "trending"
          ? TOMATO
          : LAV;
  const badgeFg = item.sourceKind === "trending" ? PAPER : INK;

  const mediaCard = (
    <div
      className="relative w-full overflow-hidden active:scale-[0.985] transition-transform"
      style={{
        aspectRatio: aspect,
        borderRadius: 16,
        background: CREAM_WARM,
        border: `2px solid ${INK}`,
        boxShadow: `3px 4px 0 ${INK}`,
      }}
    >
      {item.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={safeSrc(item.image)}
          alt={item.title}
          loading={index < 2 ? "eager" : "lazy"}
          fetchPriority={index < 2 ? "high" : undefined}
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{
            background: "linear-gradient(135deg, rgba(255,216,77,0.35), rgba(229,70,46,0.22))",
            fontSize: 38,
          }}
        >
          🍳
        </div>
      )}

      {/* Top-left subtle source tag */}
      {item.badgeText && (
        <span
          className="absolute top-2 left-2 z-10"
          style={{
            background: badgeBg,
            color: badgeFg,
            fontFamily: HAND,
            fontWeight: 700,
            fontSize: 12,
            padding: "2px 8px",
            borderRadius: 99,
            border: `1.5px solid ${INK}`,
            boxShadow: `1.5px 1.5px 0 ${INK}`,
            transform: "rotate(-2deg)",
          }}
        >
          {item.badgeText}
        </span>
      )}

      {/* Top-right 1-tap bookmark button for community/friend recipes */}
      {onSave && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onSave();
          }}
          disabled={isSaving}
          aria-label={isSaved ? "Saved to your kitchen" : `Save ${item.title}`}
          className="absolute top-2 right-2 z-10 flex items-center justify-center active:scale-90 transition-transform"
          style={{
            width: 30,
            height: 30,
            borderRadius: 99,
            background: isSaved ? TOMATO : PAPER,
            color: isSaved ? PAPER : INK,
            border: `2px solid ${INK}`,
            boxShadow: `1.5px 2px 0 ${INK}`,
          }}
        >
          {isSaved ? (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth={2}>
              <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
            </svg>
          ) : (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
            </svg>
          )}
        </button>
      )}

      {/* Bottom dark gradient scrim + crisp recipe title & metadata */}
      <div
        className="absolute inset-x-0 bottom-0"
        style={{
          padding: "28px 10px 9px",
          background:
            "linear-gradient(to top, rgba(23,20,16,0.92) 0%, rgba(23,20,16,0.58) 58%, transparent 100%)",
        }}
      >
        <div
          className="line-clamp-2"
          style={{
            fontFamily: DISP,
            fontWeight: 700,
            fontSize: 15,
            lineHeight: 1.12,
            color: PAPER,
          }}
        >
          {item.title}
        </div>
        {(item.metaText || (typeof item.rating === "number" && item.rating > 0)) && (
          <div className="flex items-center gap-1.5" style={{ marginTop: 3 }}>
            {typeof item.rating === "number" && item.rating > 0 && (
              <span style={{ fontFamily: SANS, fontSize: 11, fontWeight: 700, color: BUTTER }}>
                ★ {item.rating.toFixed(1)}
              </span>
            )}
            {item.metaText && (
              <span
                className="truncate"
                style={{ fontFamily: SANS, fontSize: 11, color: "rgba(251,247,238,0.82)" }}
              >
                {typeof item.rating === "number" && item.rating > 0 ? `· ${item.metaText}` : item.metaText}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <article data-guide={guideAnchor ? "saved-recipe" : undefined} className="min-w-0">
      {/* ShareSpot signature header: avatar + author sitting right above each card */}
      <div className="flex items-center gap-1.5" style={{ marginBottom: 6, paddingLeft: 2 }}>
        {item.authorAvatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={safeSrc(item.authorAvatarUrl)}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            style={{
              width: 22,
              height: 22,
              borderRadius: 99,
              objectFit: "cover",
              border: `1.5px solid ${INK}`,
              flexShrink: 0,
            }}
          />
        ) : (
          <span
            aria-hidden
            className="flex items-center justify-center flex-shrink-0"
            style={{
              width: 22,
              height: 22,
              borderRadius: 99,
              background: avatarColor,
              color: INK,
              fontFamily: DISP,
              fontWeight: 700,
              fontSize: 11,
              border: `1.5px solid ${INK}`,
            }}
          >
            {initial}
          </span>
        )}
        <span
          className="truncate"
          style={{
            fontFamily: SANS,
            fontSize: 12.5,
            fontWeight: 600,
            color: INK,
          }}
        >
          {item.authorName}
        </span>
        {item.sourceKind === "household" && (
          <span style={{ fontFamily: HAND, fontSize: 11.5, color: INK_SOFT, flexShrink: 0 }}>
            · home
          </span>
        )}
      </div>

      {item.href ? (
        <Link href={item.href} className="block" style={{ textDecoration: "none" }}>
          {mediaCard}
        </Link>
      ) : (
        mediaCard
      )}
    </article>
  );
});

export default RecipeMasonryCard;
