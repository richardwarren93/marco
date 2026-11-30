"use client";

// The Marco dock — symmetric 4-tab + dead-center + navigation:
// Home · Recipes · (+) · Week · You
//
// - Home    (/kitchen)   — Daily Pulse: Tonight, Daily Craving, Duels, Masonry
// - Recipes (/recipes)   — Unified Library + Explore (Saved | Explore)
// - +       (Sheet)      — Instant Create bottom sheet (Save URL, Duel, 1-Tap Cook Log)
// - Week    (/meal-plan) — Unified Plan + Groceries + Weekly Savings ROI
// - You     (/profile)   — Identity Trophy Shelf (Taste Receipt, Lifetime Savings, Settings)

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import { SPRING_STICKER, PRESS } from "@/lib/motion";
import { DISPLAY, INK, LIME, PAPER, TOMATO } from "@/lib/theme";

const QuickCreateSheet = dynamic(() => import("@/components/layout/QuickCreateSheet"), { ssr: false });

const DISP = DISPLAY;

type TabDef = {
  label: string;
  href: string;
  match: string[];
  guide: string;
  icon: (c: string) => React.ReactNode;
};

const HomeIcon = (c: string) => (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3.5 11 12 4l8.5 7" />
    <path d="M6 9.6V20h12V9.6" />
    <path d="M10 20v-5.2h4V20" />
  </svg>
);

const RecipesIcon = (c: string) => (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    <path d="M9 7h6" />
    <path d="M9 11h4" />
  </svg>
);

const WeekIcon = (c: string) => (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3" y="4.5" width="18" height="16.5" rx="2.5" />
    <path d="M16 2.5v4" />
    <path d="M8 2.5v4" />
    <path d="M3 9.5h18" />
    <path d="M8.5 14h2" />
    <path d="M13.5 14h2" />
  </svg>
);

const YouIcon = (c: string) => (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="12" cy="8.5" r="4" />
    <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
  </svg>
);

const LEFT_TABS: TabDef[] = [
  { label: "Home", href: "/kitchen", match: ["/kitchen", "/friends-stack", "/friends", "/crew", "/potluck"], guide: "tab-kitchen", icon: HomeIcon },
  { label: "Recipes", href: "/recipes", match: ["/recipes", "/discover", "/collections"], guide: "tab-recipes", icon: RecipesIcon },
];

const RIGHT_TABS: TabDef[] = [
  { label: "Week", href: "/meal-plan", match: ["/meal-plan", "/grocery"], guide: "tab-groceries", icon: WeekIcon },
  { label: "You", href: "/profile", match: ["/profile"], guide: "tab-profile", icon: YouIcon },
];

// Full-screen / modal flows where the dock should not show.
const HIDE_ON = ["/i-cooked", "/create", "/auth", "/connect", "/onboarding", "/login", "/recipes/new", "/join", "/potluck/", "/duel"];

const ALL_DOCK_ROUTES = ["/kitchen", "/recipes", "/meal-plan", "/profile", "/duel"];

export default function MarcoDock() {
  const pathname = usePathname() || "";
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const hidden = HIDE_ON.some((p) => pathname.startsWith(p));

  // Warm route chunks + RSC payloads for all primary tabs while idle
  useEffect(() => {
    if (hidden) return;
    const warm = () => {
      for (const href of ALL_DOCK_ROUTES) {
        if (href !== pathname) router.prefetch(href);
      }
    };
    const w = window as typeof window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(warm, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = setTimeout(warm, 800);
    return () => clearTimeout(t);
  }, [hidden, pathname, router]);

  if (hidden) return null;

  const isActive = (t: TabDef) => t.match.some((m) => pathname === m || pathname.startsWith(m + "/"));

  return (
    <>
      <motion.nav
        layoutRoot
        aria-label="Main"
        style={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          paddingBottom: "calc(env(safe-area-inset-bottom,0px) + 10px)",
          display: "flex",
          justifyContent: "center",
          zIndex: 50,
          pointerEvents: "none",
        }}
      >
        <div
          className="grid items-end"
          style={{
            gridTemplateColumns: "1fr 1fr auto 1fr 1fr",
            gap: 4,
            width: "min(392px, calc(100vw - 20px))",
            background: PAPER,
            border: `2.5px solid ${INK}`,
            borderRadius: 22,
            padding: "5px 7px 6px",
            boxShadow: `4px 5px 0 ${INK}`,
            pointerEvents: "auto",
          }}
        >
          {LEFT_TABS.map((t) => (
            <Tab key={t.href} t={t} active={isActive(t)} />
          ))}

          {/* Dead-center raised tomato + button opening the instant create sheet */}
          <motion.button
            type="button"
            data-guide="create"
            aria-label="Create or save"
            onClick={() => setCreateOpen(true)}
            whileTap={PRESS}
            transition={SPRING_STICKER}
            className="flex flex-col items-center"
            style={{
              background: "none",
              border: "none",
              padding: "0 4px",
              marginTop: -20,
              marginBottom: 4,
              justifySelf: "center",
              alignSelf: "center",
            }}
          >
            <span
              className="flex items-center justify-center"
              style={{
                width: 48,
                height: 48,
                borderRadius: 99,
                background: TOMATO,
                color: PAPER,
                border: `2.5px solid ${INK}`,
                boxShadow: `2.5px 3.5px 0 ${INK}`,
                fontFamily: DISP,
                fontWeight: 700,
                fontSize: 27,
                lineHeight: 1,
              }}
              aria-hidden
            >
              +
            </span>
          </motion.button>

          {RIGHT_TABS.map((t) => (
            <Tab key={t.href} t={t} active={isActive(t)} />
          ))}
        </div>
      </motion.nav>

      {createOpen && <QuickCreateSheet onClose={() => setCreateOpen(false)} />}
    </>
  );
}

function Tab({ t, active }: { t: TabDef; active: boolean }) {
  return (
    <motion.div
      whileTap={PRESS}
      transition={SPRING_STICKER}
      className="relative w-full"
      style={{ minWidth: 0 }}
    >
      <Link
        href={t.href}
        prefetch
        data-guide={t.guide}
        aria-label={t.label}
        aria-current={active ? "page" : undefined}
        className="relative flex flex-col items-center justify-center w-full"
        style={{
          minWidth: 0,
          minHeight: 46,
          padding: "5px 4px 4px",
          borderRadius: 14,
          textDecoration: "none",
        }}
      >
        {active && (
          <motion.span
            layoutId="dock-you-are-here"
            transition={SPRING_STICKER}
            aria-hidden
            style={{
              position: "absolute",
              inset: 0,
              background: LIME,
              border: `2px solid ${INK}`,
              borderRadius: 14,
              boxShadow: `2px 2px 0 ${INK}`,
              rotate: -2,
            }}
          />
        )}
        <span className="relative flex flex-col items-center">
          {t.icon(INK)}
          <span
            style={{
              fontFamily: DISP,
              fontWeight: 700,
              fontSize: 10.5,
              letterSpacing: "-0.01em",
              color: INK,
              marginTop: 2,
              opacity: active ? 1 : 0.72,
              whiteSpace: "nowrap",
            }}
          >
            {t.label}
          </span>
        </span>
      </Link>
    </motion.div>
  );
}
