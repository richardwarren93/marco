"use client";

// The Marco dock — the app's unified bottom navigation:
// Home · Recipes · Discover · + · Plan · Groceries.
// The active tab wears Marco's sliding lime sticker ("you are here"), and + is
// a raised tomato button that squashes when pressed. Ink borders and a hard
// offset shadow, like everything else that's paper in Marco.

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import { SPRING_STICKER, PRESS } from "@/lib/motion";
import { DISPLAY, INK, LIME, PAPER, TOMATO } from "@/lib/theme";

const DISP = DISPLAY;

type TabDef = {
  label: string;
  href: string;
  match: string[];
  guide: string;
  icon: (c: string) => React.ReactNode;
};

const HomeIcon = (c: string) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3.5 11 12 4l8.5 7" />
    <path d="M6 9.6V20h12V9.6" />
    <path d="M10 20v-5.2h4V20" />
  </svg>
);

const RecipesIcon = (c: string) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    <path d="M9 7h6" />
    <path d="M9 11h4" />
  </svg>
);

const DiscoverIcon = (c: string) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

const PlanIcon = (c: string) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3" y="4.5" width="18" height="16.5" rx="2.5" />
    <path d="M16 2.5v4" />
    <path d="M8 2.5v4" />
    <path d="M3 9.5h18" />
    <path d="M8.5 14h2" />
    <path d="M13.5 14h2" />
  </svg>
);

const GroceriesIcon = (c: string) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M6 8h12l-1.2 11.2a2 2 0 0 1-2 1.8H9.2a2 2 0 0 1-2-1.8L6 8Z" />
    <path d="M9 8V6a3 3 0 0 1 6 0v2" />
  </svg>
);

const LEFT_TABS: TabDef[] = [
  { label: "Home", href: "/kitchen", match: ["/kitchen", "/friends-stack", "/friends", "/crew", "/potluck"], guide: "tab-kitchen", icon: HomeIcon },
  { label: "Recipes", href: "/recipes", match: ["/recipes", "/collections"], guide: "tab-recipes", icon: RecipesIcon },
  { label: "Discover", href: "/discover", match: ["/discover"], guide: "tab-discover", icon: DiscoverIcon },
];

const RIGHT_TABS: TabDef[] = [
  { label: "Plan", href: "/meal-plan", match: ["/meal-plan"], guide: "tab-mealplan", icon: PlanIcon },
  { label: "Groceries", href: "/grocery", match: ["/grocery"], guide: "tab-groceries", icon: GroceriesIcon },
];

// Full-screen / modal flows where the dock should not show.
const HIDE_ON = ["/i-cooked", "/create", "/auth", "/connect", "/onboarding", "/login", "/recipes/new", "/join", "/potluck/", "/duel"];

const ALL_DOCK_ROUTES = ["/kitchen", "/recipes", "/discover", "/meal-plan", "/grocery", "/create"];

export default function MarcoDock() {
  const pathname = usePathname() || "";
  const router = useRouter();
  const hidden = HIDE_ON.some((p) => pathname.startsWith(p));

  // Warm route chunks + RSC payloads for all primary tabs while the browser is
  // idle so tapping any dock tab feels instant.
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
          gridTemplateColumns: "1fr 1fr 1fr auto 1fr 1fr",
          gap: 2,
          width: "min(416px, calc(100vw - 16px))",
          background: PAPER,
          border: `2.5px solid ${INK}`,
          borderRadius: 22,
          padding: "5px 6px 6px",
          boxShadow: `4px 5px 0 ${INK}`,
          pointerEvents: "auto",
        }}
      >
        {LEFT_TABS.map((t) => (
          <Tab key={t.href} t={t} active={isActive(t)} />
        ))}

        <motion.div
          whileTap={PRESS}
          transition={SPRING_STICKER}
          className="flex flex-col items-center"
          style={{
            padding: "0 3px",
            marginTop: -18,
            marginBottom: 4,
            justifySelf: "center",
            alignSelf: "center",
          }}
        >
          <Link
            href="/create"
            prefetch
            data-guide="create"
            aria-label="Add"
            className="flex items-center justify-center"
            style={{
              width: 46,
              height: 46,
              borderRadius: 99,
              background: TOMATO,
              color: PAPER,
              border: `2.5px solid ${INK}`,
              boxShadow: `2px 3px 0 ${INK}`,
              fontFamily: DISP,
              fontWeight: 700,
              fontSize: 26,
              lineHeight: 1,
              textDecoration: "none",
            }}
          >
            <span aria-hidden>+</span>
          </Link>
        </motion.div>

        {RIGHT_TABS.map((t) => (
          <Tab key={t.href} t={t} active={isActive(t)} />
        ))}
      </div>
    </motion.nav>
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
          padding: "5px 2px 4px",
          borderRadius: 13,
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
              borderRadius: 13,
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
              fontSize: 10,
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
