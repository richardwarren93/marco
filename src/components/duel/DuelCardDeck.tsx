"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useTransform, type PanInfo } from "motion/react";
import type { DuelDish } from "@/lib/entertainment";
import { PRESS, SPRING_SHEET, SPRING_STICKER } from "@/lib/motion";
import { BUTTER, CREAM_WARM, DISPLAY, INK, INK_SOFT, LIME, MONO, PAPER, TOMATO } from "@/lib/theme";

const DISP = DISPLAY;
const SANS = "system-ui, -apple-system, sans-serif";

const safeSrc = (u: string) => {
  try {
    return encodeURI(decodeURI(u));
  } catch {
    return u.replace(/ /g, "%20");
  }
};

export default function DuelCardDeck({
  dishes,
  idx,
  busy,
  skipLabel = "Skip",
  likeLabel = "I'd eat this",
  onChoice,
}: {
  dishes: DuelDish[];
  idx: number;
  busy?: boolean;
  skipLabel?: string;
  likeLabel?: string;
  onChoice: (like: boolean) => void;
}) {
  const [exitDir, setExitDir] = useState<1 | -1>(1);
  const current = dishes[idx];
  const next = dishes[idx + 1];

  // Preload upcoming card photos so every swipe reveals instantaneously.
  useEffect(() => {
    for (let offset = 1; offset <= 2; offset++) {
      const upcoming = dishes[idx + offset];
      if (upcoming?.image && typeof window !== "undefined") {
        const img = new window.Image();
        img.src = safeSrc(upcoming.image);
      }
    }
  }, [dishes, idx]);

  if (!current) return null;

  function trigger(like: boolean) {
    if (busy) return;
    setExitDir(like ? 1 : -1);
    onChoice(like);
  }

  return (
    <div className="mt-5 select-none">
      {/* Progress bar */}
      <div className="flex items-center gap-1.5">
        {dishes.map((d, i) => (
          <div
            key={d.id}
            className="flex-1 overflow-hidden"
            style={{
              height: 6,
              borderRadius: 99,
              background: "rgba(23,20,16,0.12)",
            }}
          >
            <motion.div
              initial={false}
              animate={{
                width: i < idx ? "100%" : i === idx ? "55%" : "0%",
                backgroundColor: i < idx ? LIME : TOMATO,
              }}
              transition={SPRING_SHEET}
              style={{ height: "100%", borderRadius: 99 }}
            />
          </div>
        ))}
        <span style={{ fontFamily: MONO, fontSize: 11, fontWeight: 700, color: INK_SOFT, marginLeft: 4 }}>
          {idx + 1}/{dishes.length}
        </span>
      </div>

      {/* Card Stack Container */}
      <div className="relative mt-4" style={{ aspectRatio: "4 / 4.25" }}>
        {/* Peeking next card underneath */}
        {next && (
          <motion.div
            key={`peek-${next.id}`}
            initial={{ scale: 0.92, y: 16, opacity: 0.55 }}
            animate={{ scale: 0.95, y: 10, opacity: 0.8 }}
            transition={SPRING_SHEET}
            aria-hidden
            className="pointer-events-none absolute inset-0 overflow-hidden"
            style={{
              background: PAPER,
              border: `2.5px solid ${INK}`,
              borderRadius: 24,
              boxShadow: `4px 5px 0 rgba(23,20,16,0.22)`,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={safeSrc(next.image)}
              alt=""
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
              style={{ filter: "brightness(0.88)" }}
            />
          </motion.div>
        )}

        {/* Active draggable top card */}
        <AnimatePresence mode="popLayout" custom={exitDir}>
          <SwipeableCard
            key={current.id}
            dish={current}
            exitDir={exitDir}
            busy={Boolean(busy)}
            onSwipe={(like) => trigger(like)}
          />
        </AnimatePresence>
      </div>

      {/* Subtle swipe hint */}
      <div className="mt-2.5 text-center" style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.08em", color: INK_SOFT }}>
        SWIPE CARD OR TAP BELOW
      </div>

      {/* Tactile Skip / Eat buttons */}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <motion.button
          type="button"
          disabled={busy}
          whileTap={PRESS}
          transition={SPRING_STICKER}
          onClick={() => trigger(false)}
          className="flex items-center justify-center gap-2"
          style={{
            minHeight: 56,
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
          <span>{skipLabel}</span>
        </motion.button>
        <motion.button
          type="button"
          disabled={busy}
          whileTap={PRESS}
          transition={SPRING_STICKER}
          onClick={() => trigger(true)}
          className="flex items-center justify-center gap-2"
          style={{
            minHeight: 56,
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
          <span>{busy ? "Scoring..." : likeLabel}</span>
        </motion.button>
      </div>
    </div>
  );
}

const CARD_VARIANTS = {
  initial: { scale: 0.96, y: 10, opacity: 0.85 },
  animate: { scale: 1, y: 0, opacity: 1, x: 0 },
  exit: (dir: number) => ({
    x: dir * 400,
    rotate: dir * 20,
    opacity: 0,
    transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const },
  }),
};

function SwipeableCard({
  dish,
  exitDir,
  busy,
  onSwipe,
}: {
  dish: DuelDish;
  exitDir: 1 | -1;
  busy: boolean;
  onSwipe: (like: boolean) => void;
}) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 0, 220], [-14, 0, 14]);
  const eatOpacity = useTransform(x, [25, 105], [0, 1]);
  const skipOpacity = useTransform(x, [-105, -25], [1, 0]);

  function handleDragEnd(_e: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (busy) return;
    if (info.offset.x > 95 || info.velocity.x > 450) {
      onSwipe(true);
    } else if (info.offset.x < -95 || info.velocity.x < -450) {
      onSwipe(false);
    }
  }

  return (
    <motion.div
      custom={exitDir}
      variants={CARD_VARIANTS}
      drag={busy ? false : "x"}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.85}
      onDragEnd={handleDragEnd}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={SPRING_STICKER}
      style={{
        x,
        rotate,
        background: PAPER,
        border: `2.5px solid ${INK}`,
        borderRadius: 24,
        boxShadow: `5px 6px 0 ${INK}`,
        touchAction: "pan-y",
        cursor: "grab",
      }}
      whileDrag={{ cursor: "grabbing" }}
      className="absolute inset-0 overflow-hidden"
    >
      <div className="relative h-full w-full" style={{ background: CREAM_WARM }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={safeSrc(dish.image)}
          alt={dish.title}
          fetchPriority="high"
          draggable={false}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />

        {/* Drag-reveal stamps */}
        <motion.div
          style={{
            opacity: eatOpacity,
            background: LIME,
            color: INK,
            border: `2.5px solid ${INK}`,
            boxShadow: `3px 3px 0 ${INK}`,
            transform: "rotate(-10deg)",
            fontFamily: DISP,
            fontWeight: 700,
            fontSize: 20,
          }}
          className="pointer-events-none absolute top-14 left-5 z-20 rounded-xl px-3.5 py-1.5"
        >
          🔥 I&apos;D EAT THIS
        </motion.div>
        <motion.div
          style={{
            opacity: skipOpacity,
            background: PAPER,
            color: INK,
            border: `2.5px solid ${INK}`,
            boxShadow: `3px 3px 0 ${INK}`,
            transform: "rotate(10deg)",
            fontFamily: DISP,
            fontWeight: 700,
            fontSize: 20,
          }}
          className="pointer-events-none absolute top-14 right-5 z-20 rounded-xl px-3.5 py-1.5"
        >
          ✕ SKIP
        </motion.div>

        {/* Savings sticker */}
        <span
          className="absolute top-3 left-3 z-10"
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
          save ~${Math.max(10, dish.takeoutCost - dish.homeCost)} vs takeout
        </span>
        <span
          className="absolute top-3 right-3 z-10"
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
          {dish.totalTime} MIN
        </span>

        {/* Bottom scrim & dish info */}
        <div
          className="absolute inset-x-0 bottom-0 z-10"
          style={{
            padding: "48px 18px 16px",
            background: "linear-gradient(to top, rgba(23,20,16,0.94) 0%, rgba(23,20,16,0.58) 56%, transparent 100%)",
          }}
        >
          <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 26, lineHeight: 1.08, color: PAPER }}>
            {dish.title}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5" style={{ fontFamily: SANS, fontSize: 13, color: BUTTER, fontWeight: 600 }}>
            <span>~${dish.homeCost} home</span>
            <span style={{ color: "rgba(251,247,238,0.62)" }}>vs ~${dish.takeoutCost} delivery</span>
            <span style={{ color: "rgba(251,247,238,0.78)" }}>· {dish.vibeTag}</span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
