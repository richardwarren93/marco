"use client";

// My Kitchen — ShareSpot-inspired visual recipe home in Marco's warm paper
// aesthetic, anchored by a rich dark "TODAY ON MARCO" spotlight hero,
// underline tabs (home ⌄ · friends · tables), and a staggered 2-column recipe
// photography masonry feed.

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import useSWR from "swr";
import { SPRING_STICKER } from "@/lib/motion";
import { useGuideActive } from "@/components/guide/guideStore";
import PageHeader from "@/components/layout/PageHeader";
import TodaySpotlight, { type SpotlightItem } from "@/components/kitchen/TodaySpotlight";
import RecipeMasonryCard, { type MasonryRecipeItem } from "@/components/kitchen/RecipeMasonryCard";
import DailyCravingCard from "@/components/kitchen/DailyCravingCard";
import type { LobbyPotluck } from "@/components/social/TableLobby";
import { useDiscoverSave } from "@/components/recipes/discover/useDiscoverSave";
import type { Cook, Crew, TableMember } from "@/lib/social";
import { BUTTER, DISPLAY, HAND, INK, INK_SOFT, LIME, PAPER, SURFACE, TOMATO } from "@/lib/theme";

const TableLobby = dynamic(() => import("@/components/social/TableLobby"), { ssr: false });
const KitchenReceiptSheet = dynamic(() => import("@/components/kitchen/KitchenReceiptSheet"), { ssr: false });
const TasteTwinsSection = dynamic(() => import("@/components/kitchen/TasteTwinsSection"), { ssr: false });

const DISP = DISPLAY;
const SANS = "system-ui, -apple-system, sans-serif";

type FeedItem = {
  key: string;
  source: "you" | "household" | "table";
  title: string;
  image: string | null;
  by: string | null;
  href: string | null;
  at: string;
};
type RankedItem = {
  key: string;
  title: string;
  image: string | null;
  score: number | null;
  sentiment: string | null;
  href: string | null;
};
interface KitchenData {
  name: string;
  recipeCount: number;
  cookCount: number;
  feed: FeedItem[];
  ranked: RankedItem[];
  tonight: { title: string; image: string | null; href: string } | null;
  next: { title: string; date: string; image?: string | null; href: string } | null;
  peopleCount?: number;
  weeklyGoal?: { target: number; cookedThisWeek: number; perCookSaved: number } | null;
  imessage?: { available: boolean; linked: boolean };
}
type Member = { user_id: string; role: string; profile: { display_name?: string | null } | null };
interface HouseholdData {
  household: { id: string; name: string; invite_code: string; members: Member[] } | null;
}

interface DiscoverItem {
  recipeId: string;
  title: string;
  image_url: string | null;
  meal_type: string;
  totalTime?: number;
  saveCount?: number;
  rating?: { average: number; count: number };
}
interface DiscoverResponse {
  recommended?: DiscoverItem[];
  trending?: DiscoverItem[];
}
interface TableResponse {
  me?: TableMember;
  tables?: { crew: Crew; members: TableMember[] }[];
  cooks?: Cook[];
  potlucks?: LobbyPotluck[];
  coCooks?: Record<string, string>;
}
interface FriendsActivityResponse {
  recipes?: {
    id: string;
    title: string;
    image_url: string | null;
    meal_type?: string;
    prep_time_minutes?: number | null;
    cook_time_minutes?: number | null;
    owner_name?: string;
    owner_avatar?: string | null;
    friend_name?: string;
    friend_avatar?: string | null;
    saved_by?: { name: string; avatar: string | null };
  }[];
}

type HomeTab = "home" | "friends" | "tables";
type HomeFilter = "all" | "mine" | "trending";

const fetcher = async (url: string) => {
  const r = await fetch(url);
  const v = await r.json();
  if (!r.ok) throw new Error(v.error || "Could not load.");
  return v;
};

const localISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const safeSrc = (u: string) => {
  try {
    return encodeURI(decodeURI(u));
  } catch {
    return u.replace(/ /g, "%20");
  }
};

function timeAgo(iso: string): string {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

function normTitle(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9]/g, "");
}

// Curated starter visuals so a brand-new user or empty community catalog still
// gets a mouth-watering, photo-rich masonry grid on Day 1.
const CURATED_FALLBACK: MasonryRecipeItem[] = [
  {
    key: "cur-mapo",
    recipeId: null,
    title: "Mapo Tofu",
    image: "/onboarding/recipes/mapo-tofu.jpg",
    href: "/discover",
    authorName: "Marco",
    sourceKind: "trending",
    badgeText: "🔥 trending",
    metaText: "25m · spicy",
    rating: 4.9,
  },
  {
    key: "cur-scampi",
    recipeId: null,
    title: "Garlic Shrimp Scampi",
    image: "/onboarding/recipes/shrimp scampi.jpg",
    href: "/discover",
    authorName: "Marco",
    sourceKind: "recommended",
    metaText: "20m · quick",
    rating: 4.8,
  },
  {
    key: "cur-shawarma",
    recipeId: null,
    title: "Sheet-Pan Chicken Shawarma",
    image: "/onboarding/recipes/Chicken-Shawarma-8.jpg",
    href: "/discover",
    authorName: "Marco",
    sourceKind: "trending",
    metaText: "35m · weeknight",
    rating: 4.9,
  },
  {
    key: "cur-salmon",
    recipeId: null,
    title: "Glazed Salmon Teriyaki",
    image: "/onboarding/recipes/salmon terriyaki.jpg",
    href: "/discover",
    authorName: "Marco",
    sourceKind: "recommended",
    metaText: "20m · ~$6/serving",
    rating: 4.7,
  },
  {
    key: "cur-alfredo",
    recipeId: null,
    title: "Silky Fettuccine Alfredo",
    image: "/onboarding/recipes/fettuccine-alfredo.jpg",
    href: "/discover",
    authorName: "Marco",
    sourceKind: "recommended",
    metaText: "20m · cozy",
    rating: 4.8,
  },
  {
    key: "cur-biryani",
    recipeId: null,
    title: "Spiced Lamb Biryani",
    image: "/onboarding/recipes/lamb-biryani-83e5c3d.jpg",
    href: "/discover",
    authorName: "Marco",
    sourceKind: "trending",
    metaText: "50m · weekend",
    rating: 4.9,
  },
];

export default function KitchenHub() {
  const router = useRouter();
  const guideActive = useGuideActive();
  const [tab, setTab] = useState<HomeTab>("home");
  const [homeFilter, setHomeFilter] = useState<HomeFilter>("all");
  const [showFilterBar, setShowFilterBar] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);

  const [today, setToday] = useState(() => localISO(new Date()));
  useEffect(() => {
    const sync = () => {
      if (document.visibilityState === "visible") setToday(localISO(new Date()));
    };
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);

  const { data, error, mutate } = useSWR<KitchenData>(`/api/kitchen?today=${today}`, fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 15000,
  });
  const { data: hh } = useSWR<HouseholdData>("/api/household", fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 30000,
  });
  const { data: discover } = useSWR<DiscoverResponse>("/api/recipes/discover", fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 60000,
  });
  // Only fetch /api/table once the user switches to Friends or Tables (never needed on Home).
  const { data: tableData } = useSWR<TableResponse>(
    tab === "friends" || tab === "tables" ? "/api/table" : null,
    fetcher,
    {
      revalidateOnFocus: false,
      dedupingInterval: 30000,
    }
  );
  const { data: friendsAct } = useSWR<FriendsActivityResponse>(
    tab === "friends" ? "/api/recipes/friends-activity" : null,
    fetcher,
    { revalidateOnFocus: false, dedupingInterval: 30000 }
  );

  const { savedIds, savingIds, handleSave } = useDiscoverSave();

  const myName = data?.name || "You";

  // ── Build the "TODAY ON MARCO" dark spotlight item ─────────────────────────
  const spotlightItem: SpotlightItem | null = useMemo(() => {
    if (data?.tonight) {
      const perCook = data.weeklyGoal?.perCookSaved ?? 24;
      return {
        kicker: "TONIGHT'S DINNER",
        kickerColor: LIME,
        title: data.tonight.title,
        image: data.tonight.image,
        href: data.tonight.href,
        metaLeft: `saves ~$${perCook} vs takeout`,
        metaRight: "planned for tonight",
        ctaLabel: "Start cooking →",
        isTonight: true,
      };
    }
    if (data?.next) {
      const day = new Date(`${data.next.date}T12:00:00`).toLocaleDateString("en-US", {
        weekday: "long",
      });
      return {
        kicker: `UP NEXT · ${day.toUpperCase()}`,
        kickerColor: BUTTER,
        title: data.next.title,
        image: data.next.image ?? null,
        href: data.next.href,
        metaLeft: `scheduled for ${day}`,
        ctaLabel: "View recipe →",
      };
    }
    const topTrending = (discover?.trending ?? discover?.recommended ?? []).find((r) => !!r.image_url);
    if (topTrending) {
      const avg = topTrending.rating?.average;
      const saves = topTrending.saveCount ?? 0;
      return {
        kicker: "MOST SAVED ON MARCO",
        kickerColor: "rgba(251,247,238,0.68)",
        title: topTrending.title,
        image: topTrending.image_url,
        href: `/recipes/${topTrending.recipeId}`,
        metaLeft: avg && avg > 0 ? `★ ${avg.toFixed(1)}` : "🔥 Trending today",
        metaRight: saves > 1 ? `${saves} kitchens saved` : topTrending.totalTime ? `${topTrending.totalTime}m` : undefined,
      };
    }
    return null;
  }, [data, discover]);

  // ── Build Home Masonry Items (your saves + household + community photos) ───
  const homeItems: MasonryRecipeItem[] = useMemo(() => {
    const mineAndHome: MasonryRecipeItem[] = [];
    const seen = new Set<string>();

    for (const f of data?.feed ?? []) {
      const norm = normTitle(f.title);
      seen.add(norm);
      mineAndHome.push({
        key: f.key,
        recipeId: f.href?.startsWith("/recipes/") ? f.href.replace("/recipes/", "") : null,
        title: f.title,
        image: f.image,
        href: f.href,
        authorName: f.source === "you" ? myName : f.by || (f.source === "household" ? "Household" : "Table"),
        sourceKind: f.source,
        badgeText:
          f.source === "you" ? "you saved" : f.source === "household" ? "household" : "from table",
        metaText: timeAgo(f.at),
      });
    }

    const communityPool = [...(discover?.trending ?? []), ...(discover?.recommended ?? [])];
    const community: MasonryRecipeItem[] = [];
    for (const r of communityPool) {
      if (!r.image_url) continue;
      const norm = normTitle(r.title);
      if (seen.has(norm)) continue;
      seen.add(norm);
      const isTrending = (discover?.trending ?? []).some((t) => t.recipeId === r.recipeId);
      community.push({
        key: `disc-${r.recipeId}`,
        recipeId: r.recipeId,
        title: r.title,
        image: r.image_url,
        href: `/recipes/${r.recipeId}`,
        authorName: isTrending ? "Marco Trending" : "For you",
        sourceKind: isTrending ? "trending" : "recommended",
        badgeText: isTrending && community.length < 2 && (r.saveCount ?? 0) >= 2 ? "🔥 popular" : undefined,
        metaText:
          r.totalTime && r.totalTime > 0
            ? `${r.totalTime}m`
            : r.saveCount && r.saveCount > 1
              ? `${r.saveCount} saved`
              : r.meal_type,
        rating: r.rating?.average ?? null,
        saveable: {
          recipeId: r.recipeId,
          title: r.title,
          image_url: r.image_url,
          meal_type: r.meal_type || "dinner",
        },
      });
      if (community.length >= 16) break;
    }

    if (homeFilter === "mine") return mineAndHome;
    if (homeFilter === "trending") return community.length ? community : CURATED_FALLBACK;

    // Interleave nicely: your newest 2 saves first, then blend community recipe photos
    const merged: MasonryRecipeItem[] = [];
    const lead = mineAndHome.slice(0, 2);
    const restMine = mineAndHome.slice(2);
    merged.push(...lead);

    const maxLen = Math.max(restMine.length, community.length);
    for (let i = 0; i < maxLen; i++) {
      if (community[i]) merged.push(community[i]);
      if (restMine[i]) merged.push(restMine[i]);
    }

    if (merged.length < 4) {
      for (const fallback of CURATED_FALLBACK) {
        if (!seen.has(normTitle(fallback.title))) {
          merged.push(fallback);
        }
      }
    }
    return merged;
  }, [data?.feed, discover, homeFilter, myName]);

  // ── Build Friends Masonry Items (table cooks + friends' saved recipes) ─────
  const friendItems: MasonryRecipeItem[] = useMemo(() => {
    const out: MasonryRecipeItem[] = [];
    const seen = new Set<string>();

    for (const c of tableData?.cooks ?? []) {
      const k = c.source_recipe_id ? `r-${c.source_recipe_id}` : `c-${c.id}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({
        key: `cook-${c.id}`,
        recipeId: c.source_recipe_id ?? null,
        title: c.title || "Home-cooked meal",
        image: c.photo_url,
        href: c.source_recipe_id ? `/recipes/${c.source_recipe_id}` : "/friends-stack",
        authorName: c.user_id === tableData?.me?.id ? "you" : c.author_name || "Friend",
        sourceKind: "friend",
        badgeText: "cooked 🔥",
        metaText: timeAgo(c.created_at),
      });
    }

    for (const r of friendsAct?.recipes ?? []) {
      const k = `r-${r.id}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const total = (r.prep_time_minutes ?? 0) + (r.cook_time_minutes ?? 0);
      out.push({
        key: `fr-${r.id}`,
        recipeId: r.id,
        title: r.title,
        image: r.image_url,
        href: `/recipes/${r.id}`,
        authorName: r.owner_name || r.saved_by?.name || r.friend_name || "Friend",
        authorAvatarUrl: r.owner_avatar ?? r.saved_by?.avatar ?? r.friend_avatar ?? null,
        sourceKind: "friend",
        metaText: total > 0 ? `${total}m` : r.meal_type || "saved",
        saveable: {
          recipeId: r.id,
          title: r.title,
          image_url: r.image_url,
          meal_type: r.meal_type || "dinner",
        },
      });
    }
    return out;
  }, [tableData, friendsAct]);

  // Where to place MarcoGuide's `[data-guide="saved-recipe"]` spotlight:
  // prefer the user's newest saved item in the masonry grid, else Tonight's spotlight.
  const guideCardKey = useMemo(() => {
    const own = homeItems.find((x) => x.sourceKind === "you");
    return own?.key ?? null;
  }, [homeItems]);

  const activeMasonry = tab === "home" ? homeItems : friendItems;
  const { leftCol, rightCol } = useMemo(
    () => ({
      leftCol: activeMasonry.filter((_, i) => i % 2 === 0),
      rightCol: activeMasonry.filter((_, i) => i % 2 === 1),
    }),
    [activeMasonry]
  );

  return (
    <div
      className="min-h-[100dvh]"
      style={{
        background: SURFACE,
        backgroundImage: "radial-gradient(rgba(23,20,16,0.05) 1px, transparent 1px)",
        backgroundSize: "13px 13px",
        color: INK,
        paddingBottom: 130,
      }}
    >
      {/* Keep PageHeader outside the inner px-4 wrapper so its top/side insets
          match Recipes, Discover, Plan, and Groceries to the exact pixel. */}
      <PageHeader title={data ? `${data.name}'s kitchen` : "Your kitchen"} avatar bell />

      <div className="mx-auto w-full max-w-lg px-4">
        <People hh={hh} guideActive={guideActive} />

        {error && (
          <div role="alert" className="mt-4 rounded-xl bg-white p-4" style={{ border: `2px solid ${INK}` }}>
            <p>{error.message}</p>
            <button className="mt-2 underline" onClick={() => mutate()}>
              Try again
            </button>
          </div>
        )}

        {/* ── 1. Rich Dark "TODAY ON MARCO" Editorial Spotlight ──────────── */}
        <TodaySpotlight
          todayISO={today}
          item={spotlightItem}
          goal={!guideActive ? data?.weeklyGoal : null}
          guideAnchor={!guideCardKey && !!data?.tonight}
        />

        {/* ── 1b. AI × Entertainment × Social Launcher Strip ─────────────── */}
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <Link
            href="/duel"
            className="flex items-center gap-2.5 active:scale-[0.98] transition-transform"
            style={{
              background: LIME,
              color: INK,
              border: `2px solid ${INK}`,
              borderRadius: 15,
              padding: "9px 11px",
              boxShadow: `2.5px 3px 0 ${INK}`,
              textDecoration: "none",
            }}
          >
            <span style={{ fontSize: 18, lineHeight: 1 }} aria-hidden>⚡</span>
            <div className="min-w-0 flex-1">
              <div className="truncate" style={{ fontFamily: DISP, fontWeight: 700, fontSize: 13.5, lineHeight: 1.1 }}>
                Dinner Duel
              </div>
              <div className="truncate" style={{ fontFamily: SANS, fontSize: 10.5, color: INK_SOFT, marginTop: 1 }}>
                15-sec match link
              </div>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setReceiptOpen(true)}
            className="flex items-center gap-2 text-left active:scale-[0.98] transition-transform"
            style={{
              background: PAPER,
              color: INK,
              border: `2px solid ${INK}`,
              borderRadius: 15,
              padding: "9px 10px",
              boxShadow: `2.5px 3px 0 ${INK}`,
            }}
          >
            <span style={{ fontSize: 18, lineHeight: 1 }} aria-hidden>🧾</span>
            <div className="min-w-0 flex-1">
              <div className="truncate" style={{ fontFamily: DISP, fontWeight: 700, fontSize: 13.5, lineHeight: 1.1 }}>
                Taste Receipt
              </div>
              <div className="truncate" style={{ fontFamily: SANS, fontSize: 10.5, color: INK_SOFT, marginTop: 1 }}>
                Your aura &amp; savings
              </div>
            </div>
          </button>
        </div>

        {/* ── 1c. Daily Craving ("Food Wordle" daily showdown) ───────────── */}
        {tab === "home" && <DailyCravingCard todayISO={today} />}

        {/* ── 2. ShareSpot-Style 3-Tab Underline Switcher ────────────────── */}
        <nav
          aria-label="Feed view"
          className="grid grid-cols-3 items-center"
          style={{
            marginTop: 18,
            borderBottom: "1.5px solid rgba(23,20,16,0.12)",
          }}
        >
          {(
            [
              { id: "home", label: "home", hasMenu: true },
              { id: "friends", label: "friends", hasMenu: false },
              { id: "tables", label: "tables", hasMenu: false },
            ] as const
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  if (t.id === "home" && tab === "home") {
                    setShowFilterBar((v) => !v);
                  } else {
                    setTab(t.id);
                    if (t.id !== "home") setShowFilterBar(false);
                  }
                }}
                className="relative flex items-center justify-center gap-1"
                style={{
                  background: "none",
                  border: "none",
                  padding: "10px 4px 11px",
                  fontFamily: DISP,
                  fontWeight: 700,
                  fontSize: 15.5,
                  color: active ? INK : INK_SOFT,
                  opacity: active ? 1 : 0.72,
                }}
              >
                <span>{t.label}</span>
                {t.hasMenu && (
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{
                      transform: showFilterBar && active ? "rotate(180deg)" : "none",
                      transition: "transform 0.18s ease",
                      opacity: 0.75,
                    }}
                  >
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                )}
                {active && (
                  <motion.span
                    layoutId="home-tab-underline"
                    transition={SPRING_STICKER}
                    aria-hidden
                    style={{
                      position: "absolute",
                      left: "18%",
                      right: "18%",
                      bottom: -1,
                      height: 3,
                      borderRadius: 99,
                      background: TOMATO,
                    }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Optional sub-filter pills when tapping `home ⌄` */}
        {tab === "home" && showFilterBar && (
          <div className="flex items-center gap-2" style={{ marginTop: 12 }}>
            {(
              [
                { id: "all", label: "All recipes" },
                { id: "mine", label: `My kitchen (${data?.recipeCount ?? 0})` },
                { id: "trending", label: "🔥 Trending" },
              ] as const
            ).map((f) => {
              const on = homeFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setHomeFilter(f.id)}
                  className="active:scale-95 transition-transform"
                  style={{
                    fontFamily: DISP,
                    fontWeight: 700,
                    fontSize: 12.5,
                    color: INK,
                    background: on ? LIME : PAPER,
                    border: `2px solid ${INK}`,
                    borderRadius: 99,
                    padding: "5px 12px",
                    boxShadow: on ? `2px 2px 0 ${INK}` : "none",
                  }}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        )}

        {/* ── 3. Main Tab Content ────────────────────────────────────────── */}
        {tab === "tables" ? (
          <div style={{ marginTop: 6 }}>
            <TableLobby
              tables={tableData?.tables ?? []}
              potlucks={tableData?.potlucks ?? []}
              coCooks={tableData?.coCooks ?? {}}
              myId={tableData?.me?.id ?? null}
              selected=""
              onSelect={() => router.push("/friends-stack")}
              onNew={() => router.push("/crew")}
            />
          </div>
        ) : (
          <div style={{ marginTop: 16 }}>
            {tab === "friends" && (
              <div className="mb-5">
                {friendItems.length === 0 && <TasteTwinsSection />}
              </div>
            )}

            {tab === "home" && homeFilter === "mine" && homeItems.length === 0 && (
              <div
                className="text-center"
                style={{
                  background: PAPER,
                  border: `2px dashed ${INK}`,
                  borderRadius: 16,
                  padding: "22px 16px",
                }}
              >
                <div style={{ fontFamily: HAND, fontSize: 16, color: TOMATO }}>
                  your recipe book starts here
                </div>
                <Link
                  href="/recipes?import=1"
                  className="mt-3 inline-block"
                  style={{
                    background: TOMATO,
                    color: PAPER,
                    fontFamily: DISP,
                    fontWeight: 700,
                    fontSize: 15,
                    padding: "10px 18px",
                    borderRadius: 12,
                    border: `2px solid ${INK}`,
                    boxShadow: `3px 3px 0 ${INK}`,
                  }}
                >
                  Add a recipe
                </Link>
              </div>
            )}

            {/* ── 2-Column Staggered Recipe Masonry Grid ─────────────────── */}
            {activeMasonry.length > 0 && (
              <div className="grid grid-cols-2 items-start" style={{ gap: 12 }}>
                <div className="flex flex-col" style={{ gap: 16 }}>
                  {leftCol.map((item, i) => (
                    <RecipeMasonryCard
                      key={item.key}
                      item={item}
                      index={i * 2}
                      guideAnchor={item.key === guideCardKey}
                      isSaved={item.saveable ? savedIds.has(item.saveable.recipeId) : false}
                      isSaving={item.saveable ? savingIds.has(item.saveable.recipeId) : false}
                      onSave={item.saveable ? () => handleSave(item.saveable!) : undefined}
                    />
                  ))}
                </div>
                <div className="flex flex-col" style={{ gap: 16, paddingTop: 6 }}>
                  {rightCol.map((item, i) => (
                    <RecipeMasonryCard
                      key={item.key}
                      item={item}
                      index={i * 2 + 1}
                      guideAnchor={item.key === guideCardKey}
                      isSaved={item.saveable ? savedIds.has(item.saveable.recipeId) : false}
                      isSaving={item.saveable ? savingIds.has(item.saveable.recipeId) : false}
                      onSave={item.saveable ? () => handleSave(item.saveable!) : undefined}
                    />
                  ))}
                </div>
              </div>
            )}
            {/* When real friends exist, also surface Taste Twins below their masonry */}
            {tab === "friends" && friendItems.length > 0 && (
              <div className="mt-8">
                <TasteTwinsSection />
              </div>
            )}
          </div>
        )}

        {/* ── 4. Compact Top Cooks Strip (only when user has cooks) ──────── */}
        {!guideActive && tab === "home" && (data?.ranked?.length ?? 0) > 0 && (
          <TopCooksStrip ranked={data!.ranked} />
        )}

        {/* ── 5. Contextual Shortcuts (Text Marco + Household) ───────────── */}
        {!guideActive && tab === "home" && <KitchenShortcuts hh={hh} imessage={data?.imessage} />}
      </div>

      {/* Lazy-loaded Kitchen Receipt modal */}
      {receiptOpen && <KitchenReceiptSheet onClose={() => setReceiptOpen(false)} />}
    </div>
  );
}

function TopCooksStrip({ ranked }: { ranked: RankedItem[] }) {
  return (
    <section style={{ marginTop: 26 }} aria-label="Top cooks">
      <div className="flex items-baseline justify-between px-1" style={{ marginBottom: 10 }}>
        <h2 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 18, color: INK }}>top cooks</h2>
        <Link href="/i-cooked" style={{ fontFamily: HAND, fontSize: 14.5, color: TOMATO }}>
          + log a cook
        </Link>
      </div>
      <div className="flex gap-2.5 overflow-x-auto pb-2" style={{ scrollbarWidth: "none" }}>
        {ranked.slice(0, 8).map((c) => {
          const card = (
            <div
              className="flex-shrink-0"
              style={{
                width: 124,
                background: PAPER,
                border: `2px solid ${INK}`,
                borderRadius: 12,
                padding: 6,
                boxShadow: `2px 3px 0 ${INK}`,
              }}
            >
              <div className="relative overflow-hidden" style={{ aspectRatio: "1/1", borderRadius: 7, border: `1.5px solid ${INK}` }}>
                {c.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={safeSrc(c.image)} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center" style={{ background: "rgba(255,216,77,0.3)", fontSize: 24 }}>
                    🍳
                  </div>
                )}
                {c.score !== null && (
                  <span
                    className="absolute top-1 right-1"
                    style={{
                      background: LIME,
                      color: INK,
                      fontFamily: DISP,
                      fontWeight: 700,
                      fontSize: 11,
                      padding: "1px 6px",
                      borderRadius: 6,
                      border: `1.5px solid ${INK}`,
                    }}
                  >
                    {c.score.toFixed(1)}
                  </span>
                )}
              </div>
              <div className="truncate" style={{ fontFamily: DISP, fontWeight: 700, fontSize: 12.5, color: INK, marginTop: 5 }}>
                {c.title}
              </div>
            </div>
          );
          return c.href ? (
            <Link key={c.key} href={c.href} style={{ textDecoration: "none" }}>
              {card}
            </Link>
          ) : (
            <div key={c.key}>{card}</div>
          );
        })}
      </div>
    </section>
  );
}

function KitchenShortcuts({
  hh,
  imessage,
}: {
  hh: HouseholdData | undefined;
  imessage?: { available: boolean; linked: boolean };
}) {
  const shared = (hh?.household?.members?.length ?? 0) >= 2;
  const showText = imessage ? !imessage.linked : false;
  const showHousehold = !shared;
  if (!showText && !showHousehold) return null;

  return (
    <section style={{ marginTop: 24 }} aria-label="Make Marco effortless">
      <div className="grid gap-2.5" style={{ gridTemplateColumns: showText && showHousehold ? "1fr 1fr" : "1fr" }}>
        {showText && (
          <Link
            href="/connect/imessage"
            className="block active:scale-[0.98] transition-transform"
            style={{
              background: PAPER,
              border: `2px solid ${INK}`,
              borderRadius: 14,
              padding: "11px 12px",
              boxShadow: `2px 3px 0 ${INK}`,
            }}
          >
            <div style={{ fontSize: 18 }} aria-hidden>
              💬
            </div>
            <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 14.5, color: INK, marginTop: 4, lineHeight: 1.1 }}>
              Text Marco
            </div>
            <div style={{ fontFamily: SANS, fontSize: 11.5, color: INK_SOFT, marginTop: 3 }}>
              Save TikTok &amp; IG links by text
            </div>
          </Link>
        )}
        {showHousehold && (
          <Link
            href="/profile/household"
            className="block active:scale-[0.98] transition-transform"
            style={{
              background: PAPER,
              border: `2px solid ${INK}`,
              borderRadius: 14,
              padding: "11px 12px",
              boxShadow: `2px 3px 0 ${INK}`,
            }}
          >
            <div style={{ fontSize: 18 }} aria-hidden>
              🏠
            </div>
            <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 14.5, color: INK, marginTop: 4, lineHeight: 1.1 }}>
              Share your kitchen
            </div>
            <div style={{ fontFamily: SANS, fontSize: 11.5, color: INK_SOFT, marginTop: 3 }}>
              Sync plan &amp; groceries with household
            </div>
          </Link>
        )}
      </div>
    </section>
  );
}

function People({ hh, guideActive }: { hh: HouseholdData | undefined; guideActive: boolean }) {
  const [copied, setCopied] = useState(false);
  if (!hh || guideActive) return null;
  const members = hh.household?.members ?? [];
  const shared = members.length >= 2;
  const waitingCode = hh.household && !shared ? hh.household.invite_code : null;
  if (!waitingCode) return null;
  return (
    <div className="flex items-center gap-2" style={{ marginTop: 12, padding: "0 4px" }}>
      <span className="min-w-0 flex-1" style={{ fontFamily: HAND, fontSize: 14, color: INK, opacity: 0.8 }}>
        waiting for your household — share your code
      </span>
      <button
        onClick={() => {
          navigator.clipboard
            ?.writeText(waitingCode)
            .then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            })
            .catch(() => {});
        }}
        aria-label={`Copy household code ${waitingCode}`}
        className="flex-shrink-0 active:scale-95 transition-transform"
        style={{
          background: PAPER,
          border: `2px solid ${INK}`,
          borderRadius: 9,
          padding: "6px 12px",
          minHeight: 44,
          fontFamily: "ui-monospace, monospace",
          fontWeight: 700,
          fontSize: 13,
          color: INK,
        }}
      >
        {copied ? "copied!" : waitingCode}
      </button>
    </div>
  );
}
