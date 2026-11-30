"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useToast } from "@/components/ui/Toast";
import type { BadgeProgress } from "@/lib/badges";
import { guideStore } from "@/components/guide/guideStore";

const AchievementModal = dynamic(
  () => import("./celebrations").then((m) => m.AchievementModal),
  { ssr: false }
);

const SEEN_KEY = "marco_seen_badges";
const LAST_CHECK_KEY = "marco_badges_last_check";
// Minimum cooldown between background badge checks so tab-focusing doesn't
// hammer the multi-table /api/badges endpoint on every app switch.
const CHECK_COOLDOWN_MS = 10 * 60 * 1000;
// Full celebration modals for up to this many new badges at once; anything
// beyond (e.g. a lapsed user returning to a pile) falls back to toasts so we
// never chain a wall of takeovers.
const MAX_MODALS = 3;

/**
 * Lightweight global badge checker. Mounts in the root layout and checks for
 * newly earned badges on mount and when the tab regains focus. New badges get
 * the full confetti AchievementModal (sequentially, one at a time); overflow
 * beyond MAX_MODALS gets the staggered toast treatment.
 */
export default function BadgeChecker() {
  const { showToast } = useToast();
  const checking = useRef(false);
  const [modalQueue, setModalQueue] = useState<BadgeProgress[]>([]);

  async function checkBadges() {
    if (checking.current) return;

    // Don't check badges on landing/onboarding pages (user may not be logged in)
    const path = window.location.pathname;
    if (path === "/" || path.startsWith("/onboarding") || path.startsWith("/auth")) return;
    // Never interrupt the first-run guide (or its graduation) — badges can
    // celebrate on the next visit.
    if (guideStore.snapshot()) return;

    // Cooldown across navigations / visibility toggles so we don't query
    // /api/badges on every focus switch.
    try {
      const last = Number(sessionStorage.getItem(LAST_CHECK_KEY) || "0");
      if (Date.now() - last < CHECK_COOLDOWN_MS) return;
      sessionStorage.setItem(LAST_CHECK_KEY, String(Date.now()));
    } catch {
      // sessionStorage unavailable
    }

    checking.current = true;

    try {
      const res = await fetch("/api/badges");
      if (!res.ok) return;
      const data = await res.json();
      const progress: BadgeProgress[] = data.progress || [];
      const earnedBadges = progress.filter((p) => p.earned);
      if (earnedBadges.length === 0) return;

      let seen: string[] = [];
      try {
        seen = JSON.parse(localStorage.getItem(SEEN_KEY) || "[]");
      } catch {
        // localStorage unavailable
      }

      const newBadges = earnedBadges.filter((p) => !seen.includes(p.badge.id));

      // Mark ALL new badges seen up front so a refocus while a modal is open
      // can't re-enqueue the same unlocks.
      try {
        localStorage.setItem(SEEN_KEY, JSON.stringify(earnedBadges.map((p) => p.badge.id)));
      } catch {
        // localStorage unavailable
      }

      if (newBadges.length === 0) return;

      // First few get the full confetti modal, shown one at a time.
      setModalQueue((q) => [...q, ...newBadges.slice(0, MAX_MODALS)]);

      // Overflow keeps the old staggered toast treatment.
      newBadges.slice(MAX_MODALS).forEach((p, i) => {
        setTimeout(() => {
          showToast(`${p.badge.icon} Badge Unlocked: ${p.badge.name}`, {
            variant: "badge",
            duration: 4000,
          });
        }, i * 1500);
      });
    } catch {
      // Silently fail — badge check is non-critical
    } finally {
      checking.current = false;
    }
  }

  useEffect(() => {
    // Check on mount once the browser is idle (never compete with initial paint)
    let cancelled = false;
    const run = () => { if (!cancelled) void checkBadges(); };
    const w = window as typeof window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId: number | null = null;
    const t = setTimeout(() => {
      if (typeof w.requestIdleCallback === "function") {
        idleId = w.requestIdleCallback(run, { timeout: 3000 });
      } else {
        run();
      }
    }, 3500);

    // Re-check when tab regains focus (gated by CHECK_COOLDOWN_MS)
    function onVisibilityChange() {
      if (document.visibilityState === "visible") {
        void checkBadges();
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      clearTimeout(t);
      if (idleId !== null && typeof w.cancelIdleCallback === "function") {
        w.cancelIdleCallback(idleId);
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sequential celebration: show the head of the queue; closing advances it.
  if (modalQueue.length === 0) return null;
  return (
    <AchievementModal
      badge={modalQueue[0]}
      onClose={() => setModalQueue((q) => q.slice(1))}
    />
  );
}
