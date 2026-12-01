"use client";

import { useState, useRef, useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import useSWR from "swr";
import { createClient } from "@/lib/supabase/client";
import type { UserProfile, CookingGoal } from "@/types";
import { useRecipes, useCollections, useProfile, apiFetcher } from "@/lib/hooks/use-data";
import type { TomatoHealthState } from "@/lib/gamification";
import PageHeader from "@/components/layout/PageHeader";
import { TastePreviewCard, BadgesPreviewCard } from "@/components/profile/PreviewCards";
import KitchenSurface from "@/components/layout/KitchenSurface";
import { BUTTER, DISPLAY, HAND, INK, INK_MUTED, LIME, MONO, PAPER, TOMATO } from "@/lib/theme";

const KitchenReceiptSheet = dynamic(() => import("@/components/kitchen/KitchenReceiptSheet"), { ssr: false });
const ReportBugSheet = dynamic(() => import("@/components/profile/ReportBugSheet"), { ssr: false });

interface ReceiptSummary {
  persona: { title: string; emoji: string };
  aiRead: string;
  stats: { perCookSaved: number; projectedAnnual: number; cooksThisWeek: number; weeklyTarget: number };
}

/* Profile hub — identity + living stats up top, features as visual tiles
   (Taste DNA, Badges, Tomatoes, Household), the weekly recap, and the one-time
   settings collapsed into a menu (Food preferences, Text Marco, Notifications,
   Account). Every tile previews live state; the deep content lives on
   /profile/{taste,badges,preferences,household,text,notifications,account}. */

interface TasteTile {
  all?: { sweet: number; savory: number; richness: number; tangy: number; spicy: number };
  cuisines?: { id: string; label: string; flag: string }[];
}
interface BadgesTile {
  earned?: number;
  total?: number;
  progress?: { earned: boolean; badge?: { icon?: string } }[];
}
interface TomatoTile { balance?: number; mascot?: { state: TomatoHealthState; streak: number } }
interface HouseholdTile {
  household?: { name: string; members?: { display_name: string }[] } | null;
}

/* Paper with an ink edge and a hard offset shadow — the same card the
   Kitchen, the Table and the sheets use. Profile was still wearing the July
   design (white cards, blurred shadows, Tailwind greys) while the rest of the
   app moved to this in October. */
const TILE_STYLE = {
  background: PAPER,
  border: `2.5px solid ${INK}`,
  boxShadow: `4px 5px 0 ${INK}`,
  borderRadius: 16,
} as const;

function Chevron() {
  return (
    <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke={INK} strokeWidth={2.5} style={{ opacity: 0.45 }}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
    </svg>
  );
}

export default function ProfilePage() {
  const { data: profileData, isLoading: profileLoading, mutate: mutateProfile } = useProfile();
  const { data: recipes = [], isLoading: recipesLoading } = useRecipes();
  const { data: collectionsData, isLoading: collectionsLoading } = useCollections();
  const { data: friendsData, isLoading: friendsLoading } = useSWR("/api/friends", apiFetcher, { revalidateOnFocus: false });
  const { data: goalData, isLoading: goalLoading, mutate: mutateGoal } = useSWR("/api/cooking-goal", apiFetcher, { revalidateOnFocus: false });

  // Tile previews — never gate the page on these; each tile has its own idle state.
  const { data: taste } = useSWR<TasteTile>("/api/taste-profile", apiFetcher, { revalidateOnFocus: false });
  const { data: badges } = useSWR<BadgesTile>("/api/badges", apiFetcher, { revalidateOnFocus: false });
  const { data: tomatoes } = useSWR<TomatoTile>("/api/tomatoes", apiFetcher, { revalidateOnFocus: false });
  const { data: householdData } = useSWR<HouseholdTile>("/api/household", apiFetcher, { revalidateOnFocus: false });
  const { data: receipt } = useSWR<ReceiptSummary>("/api/kitchen-receipt", apiFetcher, { revalidateOnFocus: false, dedupingInterval: 60000 });
  const { data: imsg } = useSWR<{ linked?: boolean }>("/api/imessage/link", apiFetcher, { revalidateOnFocus: false });
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [bugSheetOpen, setBugSheetOpen] = useState(false);

  // Guest detection — the hub only shows a slim banner; the upgrade flow lives
  // on /profile/account.
  const [isGuest, setIsGuest] = useState(false);
  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then((result: { data: { user: { is_anonymous?: boolean } | null } }) => {
      setIsGuest(result.data.user?.is_anonymous === true);
    });
  }, []);

  const profile: UserProfile | null = profileData?.profile ?? null;
  const goal: CookingGoal | null = goalData?.goal ?? null;
  const loading = profileLoading || recipesLoading || collectionsLoading || friendsLoading || goalLoading;

  const stats = {
    recipes: recipes.length,
    collections: (collectionsData?.collections ?? []).length,
    friends: (friendsData?.friends ?? []).length,
  };

  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [showGoalPicker, setShowGoalPicker] = useState(false);
  const [savingGoal, setSavingGoal] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const goalTarget = goal?.weekly_target ?? 0;

  useEffect(() => {
    if (profile?.display_name && !editing) {
      setDisplayName(profile.display_name);
    }
  }, [profile?.display_name, editing]);

  async function handleSave() {
    setSaving(true);
    const res = await fetch("/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ display_name: displayName }),
    });
    if (res.ok) {
      await mutateProfile();
      setEditing(false);
    }
    setSaving(false);
  }

  async function handleGoalSelect(value: number) {
    setSavingGoal(true);
    try {
      const res = await fetch("/api/cooking-goal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weekly_target: value }),
      });
      if (res.ok) await mutateGoal();
    } catch { /* ignore */ }
    setSavingGoal(false);
    setShowGoalPicker(false);
  }

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return;

    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const uploadRes = await fetch("/api/upload-image", { method: "POST", body: formData });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) throw new Error(uploadData.error);

      const profileRes = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar_url: uploadData.url }),
      });
      if (profileRes.ok) await mutateProfile();
    } catch {
      // upload failed silently
    } finally {
      setUploadingAvatar(false);
      e.target.value = "";
    }
  }

  if (loading) {
    return (
      <KitchenSurface>
        <div className="max-w-lg mx-auto">
        <div className="h-28 skeleton-warm" style={{ borderBottom: `2.5px solid ${INK}` }} />
        <div className="px-5 -mt-10 space-y-4">
          <div className="w-20 h-20 rounded-full skeleton-warm mx-auto" style={{ border: `2.5px solid ${INK}` }} />
          <div className="h-5 skeleton-warm rounded-2xl w-32 mx-auto" />
          <div className="grid grid-cols-2 gap-2.5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-24 skeleton-warm rounded-2xl" />
            ))}
          </div>
          <div className="h-40 skeleton-warm rounded-2xl" />
        </div>
        </div>
      </KitchenSurface>
    );
  }

  const initials = (profile?.display_name || "?")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  // ── Card preview values ──
  const tasteScores = taste?.all ?? null;
  const earnedIcons = (badges?.progress ?? [])
    .filter((p) => p.earned)
    .slice(0, 6)
    .map((p) => p.badge?.icon || "🏅");

  const streak = tomatoes?.mascot?.streak ?? 0;
  const household = householdData?.household ?? null;
  const verifiedPhone = Boolean(profile?.phone_verified_at && profile?.phone);


  return (
    <KitchenSurface>
      <div className="max-w-lg mx-auto">
      <PageHeader title="You" bell balance />

      {/* ── Guest banner — slim; the upgrade flow lives on the Account page ── */}
      {isGuest && (
        <Link
          href="/profile/account"
          className="mx-4 mt-3 p-3.5 flex items-center gap-3 active:scale-[0.99] transition-transform"
          style={{ background: BUTTER, border: `2.5px solid ${INK}`, borderRadius: 16, boxShadow: `3px 4px 0 ${INK}` }}
        >
          <span className="text-xl flex-shrink-0">🔒</span>
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-bold" style={{ color: INK }}>Secure your account</p>
            <p className="text-[11.5px]" style={{ color: INK_MUTED }}>Add an email so you never lose your recipes</p>
          </div>
          <Chevron />
        </Link>
      )}

      {/* ── Banner + Avatar ── */}
      <div className="relative">
        {/* A lime band instead of the stock photo banner — the same sticker
            green the dock uses for "you are here". */}
        <div
          className="h-28 sm:h-32"
          style={{ background: LIME, borderTop: `2.5px solid ${INK}`, borderBottom: `2.5px solid ${INK}` }}
        />

        <div className="absolute left-1/2 -translate-x-1/2 -bottom-10 z-10">
          <button
            onClick={() => avatarInputRef.current?.click()}
            disabled={uploadingAvatar}
            className="relative w-20 h-20 rounded-full group"
            style={{ border: `2.5px solid ${INK}`, boxShadow: `3px 4px 0 ${INK}`, background: PAPER, transform: "rotate(-3deg)" }}
          >
            {profile?.avatar_url ? (
              <Image src={profile.avatar_url} alt={profile.display_name} width={80} height={80} className="w-20 h-20 rounded-full object-cover" />
            ) : (
              <div className="w-20 h-20 rounded-full flex items-center justify-center" style={{ background: INK, color: PAPER, fontFamily: DISPLAY, fontWeight: 700, fontSize: 26 }}>
                {initials}
              </div>
            )}
            <div className="absolute inset-0 rounded-full bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
              {uploadingAvatar ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <span className="text-white opacity-0 group-hover:opacity-100 transition-opacity">📷</span>
              )}
            </div>
          </button>
        </div>
      </div>

      <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleAvatarChange} className="hidden" />

      {/* ── Name + streak chip ── */}
      <div className="text-center pt-14 px-6 pb-1">
        {editing ? (
          <div className="space-y-3">
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full max-w-[260px] px-3 py-2.5 text-center text-xl outline-none mx-auto block"
              style={{ background: PAPER, border: `2.5px solid ${INK}`, borderRadius: 12, fontFamily: DISPLAY, fontWeight: 700, color: INK }}
              autoFocus
            />
            <div className="flex items-center justify-center gap-2">
              <button onClick={handleSave} disabled={saving} className="px-5 py-2 active:scale-95 transition-all" style={{ background: TOMATO, color: PAPER, fontFamily: DISPLAY, fontWeight: 700, fontSize: 14, border: `2.5px solid ${INK}`, borderRadius: 12, boxShadow: `2px 3px 0 ${INK}` }}>
                {saving ? "Saving..." : "Save"}
              </button>
              <button onClick={() => { setEditing(false); setDisplayName(profile?.display_name || ""); }} className="px-5 py-2 active:scale-95 transition-all" style={{ background: PAPER, color: INK, fontFamily: DISPLAY, fontWeight: 700, fontSize: 14, border: `2.5px solid ${INK}`, borderRadius: 12 }}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setEditing(true)}
            className="inline-flex items-center gap-2 active:scale-[0.98] transition-transform"
          >
            <h1 className="text-[22px]" style={{ color: INK, fontFamily: DISPLAY, fontWeight: 700, letterSpacing: "-0.02em" }}>
              {profile?.display_name}
            </h1>
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: INK, opacity: 0.45 }}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
            </svg>
          </button>
        )}

        {!editing && tomatoes && (
          <div className="pt-2">
            <Link
              href="/tomatoes"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] active:scale-95 transition-transform"
              style={{ background: PAPER, color: INK, fontFamily: HAND, fontSize: 14, border: `2px solid ${INK}`, borderRadius: 99, boxShadow: `2px 2px 0 ${INK}`, transform: "rotate(-1.5deg)" }}
            >
              {streak > 0 ? <>🔥 {streak}-day streak</> : <>🍅 {tomatoes.balance ?? 0}</>}
              {streak > 0 && <span style={{ opacity: 0.7 }}>· 🍅 {tomatoes.balance ?? 0}</span>}
            </Link>
          </div>
        )}
      </div>

      {/* ── Identity Trophy Card: Cooking Aura + Annual Savings Pace ── */}
      {receipt && (
        <div
          className="mx-4 mt-3 overflow-hidden"
          style={{
            background: "linear-gradient(155deg, #211B16 0%, #15120F 65%, #1E1611 100%)",
            color: PAPER,
            border: `2.5px solid ${INK}`,
            borderRadius: 20,
            padding: "14px 15px",
            boxShadow: `4px 5px 0 rgba(23,20,16,0.28)`,
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.14em", color: BUTTER, fontWeight: 700 }}>
                YOUR COOKING AURA
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                <span style={{ fontSize: 19 }}>{receipt.persona.emoji}</span>
                <span className="truncate" style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 18, color: LIME }}>
                  {receipt.persona.title}
                </span>
              </div>
            </div>
            <span
              className="flex-shrink-0"
              style={{
                background: LIME,
                color: INK,
                fontFamily: MONO,
                fontSize: 10.5,
                fontWeight: 700,
                padding: "3px 8px",
                borderRadius: 99,
                border: `1.5px solid ${INK}`,
              }}
            >
              ~${receipt.stats.projectedAnnual.toLocaleString()}/yr
            </span>
          </div>
          <p className="mt-2 text-[12.5px] leading-snug" style={{ color: "rgba(251,247,238,0.82)" }}>
            &ldquo;{receipt.aiRead}&rdquo;
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => setReceiptOpen(true)}
              className="flex-1 active:scale-95 transition-transform"
              style={{
                minHeight: 38,
                background: PAPER,
                color: INK,
                fontFamily: DISPLAY,
                fontWeight: 700,
                fontSize: 13.5,
                border: `2px solid ${INK}`,
                borderRadius: 12,
              }}
            >
              🧾 Full Taste Receipt
            </button>
            <Link
              href="/duel"
              className="flex items-center justify-center active:scale-95 transition-transform"
              style={{
                minHeight: 38,
                padding: "0 13px",
                background: TOMATO,
                color: PAPER,
                fontFamily: DISPLAY,
                fontWeight: 700,
                fontSize: 13.5,
                border: `2px solid ${INK}`,
                borderRadius: 12,
                textDecoration: "none",
              }}
            >
              ⚡ Duel
            </Link>
          </div>
        </div>
      )}

      {/* ── Stats — single card, horizontal divisions ── */}
      <div className="mx-4 mt-3 overflow-hidden" style={TILE_STYLE}>
        <div className="grid grid-cols-4">
          <Link
            href="/recipes"
            className="flex flex-col items-center gap-1 py-4 active:bg-black/[0.04] transition-colors"
            style={{ borderRight: `2px solid ${INK}` }}
          >
            <span className="text-3xl" style={{ color: INK, fontFamily: DISPLAY, fontWeight: 700 }}>{stats.recipes}</span>
            <span className="text-[10px] uppercase tracking-wider" style={{ color: INK, opacity: 0.6, fontFamily: "var(--font-mono)" }}>Recipes</span>
          </Link>

          <Link
            href="/collections"
            className="flex flex-col items-center gap-1 py-4 active:bg-black/[0.04] transition-colors"
            style={{ borderRight: `2px solid ${INK}` }}
          >
            <span className="text-3xl" style={{ color: INK, fontFamily: DISPLAY, fontWeight: 700 }}>{stats.collections}</span>
            <span className="text-[10px] uppercase tracking-wider" style={{ color: INK, opacity: 0.6, fontFamily: "var(--font-mono)" }}>Collections</span>
          </Link>

          <Link
            href="/friends"
            className="flex flex-col items-center gap-1 py-4 active:bg-black/[0.04] transition-colors"
            style={{ borderRight: `2px solid ${INK}` }}
          >
            <span className="text-3xl" style={{ color: INK, fontFamily: DISPLAY, fontWeight: 700 }}>{stats.friends}</span>
            <span className="text-[10px] uppercase tracking-wider" style={{ color: INK, opacity: 0.6, fontFamily: "var(--font-mono)" }}>Friends</span>
          </Link>

          <button
            onClick={() => setShowGoalPicker(!showGoalPicker)}
            className="relative flex flex-col items-center gap-1 py-4 active:bg-black/[0.04] transition-colors"
          >
            <span className="text-3xl" style={{ color: INK, fontFamily: DISPLAY, fontWeight: 700 }}>{goalTarget || "–"}</span>
            <span className="text-[10px] uppercase tracking-wider" style={{ color: INK, opacity: 0.6, fontFamily: "var(--font-mono)" }}>Per Week</span>
          </button>
        </div>

        {/* Goal picker dropdown */}
        {showGoalPicker && (
          <>
            <div className="fixed inset-0 z-20" onClick={() => setShowGoalPicker(false)} />
            <div className="relative z-30 p-3 animate-pop-in" style={{ borderTop: `2px solid ${INK}` }}>
              <p className="text-[10px] uppercase tracking-wider text-center mb-2" style={{ color: INK, opacity: 0.6, fontFamily: "var(--font-mono)" }}>Meals per week goal</p>
              <div className="grid grid-cols-7 gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <button
                    key={n}
                    onClick={() => handleGoalSelect(n)}
                    disabled={savingGoal}
                    className="w-full aspect-square text-sm transition-all active:scale-90"
                    style={{
                      background: n === goalTarget ? TOMATO : PAPER,
                      color: n === goalTarget ? PAPER : INK,
                      border: `2px solid ${INK}`,
                      borderRadius: 10,
                      fontFamily: DISPLAY,
                      fontWeight: 700,
                      boxShadow: n === goalTarget ? `2px 2px 0 ${INK}` : undefined,
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Feature cards — each background previews what's inside ── */}
      <div className="mx-4 mt-3 grid grid-cols-2 gap-3">
        <TastePreviewCard scores={tasteScores} />
        <BadgesPreviewCard earned={badges?.earned} total={badges?.total} icons={earnedIcons} />
      </div>

      {/* ── Settings menu ── */}
      <div className="mx-4 mt-4 overflow-hidden" style={TILE_STYLE}>
        {[
          { href: "/profile/history", icon: "📖", label: "Cooking history", hint: undefined as string | undefined },
          { href: "/profile/household", icon: "🏠", label: "Household", hint: household?.name as string | undefined },
          { href: "/profile/preferences", icon: "🥗", label: "Food preferences", hint: undefined as string | undefined },
          { href: "/profile/text", icon: "💬", label: "Text Marco", hint: imsg?.linked || verifiedPhone ? "Linked" : undefined },
          { href: "/profile/notifications", icon: "🔔", label: "Notifications", hint: undefined },
          { href: "/profile/account", icon: "👤", label: "Account", hint: isGuest ? "Guest — add an email" : undefined },
        ].map((row, i, arr) => (
          <Link
            key={row.href}
            href={row.href}
            className="flex items-center gap-3 px-4 py-3.5 active:bg-black/[0.03] transition-colors"
            style={i < arr.length - 1 ? { borderBottom: `2px solid ${INK}1f` } : undefined}
          >
            <span className="text-[16px] flex-shrink-0" aria-hidden>{row.icon}</span>
            <span className="text-[13.5px] flex-1" style={{ color: INK, fontFamily: DISPLAY, fontWeight: 700 }}>{row.label}</span>
            {row.hint && <span className="text-[12px] flex-shrink-0" style={{ color: INK, opacity: 0.55, fontFamily: HAND }}>{row.hint}</span>}
            <Chevron />
          </Link>
        ))}

        {/* Report a bug — opens inline modal with description + screenshots */}
        <button
          type="button"
          onClick={() => setBugSheetOpen(true)}
          className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-black/[0.03] transition-colors"
          style={{ borderTop: `2px solid ${INK}1f`, background: "transparent" }}
        >
          <span className="text-[16px] flex-shrink-0" aria-hidden>🐛</span>
          <span className="text-[13.5px] flex-1" style={{ color: INK, fontFamily: DISPLAY, fontWeight: 700 }}>
            Report a bug
          </span>
          <span className="text-[12px] flex-shrink-0" style={{ color: INK, opacity: 0.55, fontFamily: HAND }}>
            screenshots welcome
          </span>
          <Chevron />
        </button>
      </div>
      {receiptOpen && <KitchenReceiptSheet onClose={() => setReceiptOpen(false)} />}
      {bugSheetOpen && <ReportBugSheet onClose={() => setBugSheetOpen(false)} />}
      </div>
    </KitchenSurface>
  );
}
