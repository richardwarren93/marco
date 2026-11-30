"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import TomatoMascot from "@/components/gamification/TomatoMascot";
import {
  HOUSEHOLD_META,
  clearDraft,
  estimateSavings,
  formatMoney,
  loadDraft,
  type OnboardingDraft,
} from "@/lib/onboarding-draft";
import { BUTTER, DISPLAY, HAND, INK, INK_SOFT, LIME, PAPER, SURFACE, TOMATO } from "@/lib/theme";

const DISP = DISPLAY;
const SANS = "system-ui, -apple-system, sans-serif";
const DOTS = "radial-gradient(rgba(23,20,16,0.05) 1px, transparent 1px)";

// Final pre-kitchen beat: confirm the user's name and persist the weekly goal &
// household shape collected in the pre-auth savings funnel, then hand off to
// /kitchen where MarcoGuide locks in allergies, taste, first recipe, and first plan.
export default function OnboardingPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [draft, setDraft] = useState<OnboardingDraft | null>(null);

  useEffect(() => {
    setDraft(loadDraft());
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      const r = await fetch("/api/profile", { cache: "no-store" });
      if (r.status === 401) {
        await createClient().auth.signOut().catch(() => {});
        router.replace("/auth/login");
        return;
      }
      if (!r.ok) throw new Error("Your profile could not be loaded. Please retry.");
      const data = await r.json();
      if (!active) return;
      if (data.profile?.onboarding_completed) { router.replace("/kitchen"); return; }
      // Don't greet people by their email handle — only keep a real name.
      const dn: string = data.profile?.display_name || "";
      const { data: auth } = await createClient().auth.getUser();
      const handle = (auth.user?.email || "").split("@")[0];
      if (!active) return;
      setName(dn && dn !== handle && !/[@+]|\d{4,}/.test(dn) ? dn : ""); setReady(true);
    }
    void load().catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [router, reload]);

  const savings = draft ? estimateSavings(draft) : null;

  async function finish(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const payload: Record<string, unknown> = { display_name: name.trim() };
      if (draft) {
        payload.weekly_target = draft.weeklyTarget;
        payload.household_size = HOUSEHOLD_META[draft.household].size;
        payload.household_type = HOUSEHOLD_META[draft.household].type;
      }
      const r = await fetch("/api/onboarding/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const value = await r.json(); if (!r.ok) throw new Error(value.error || "Could not save your setup.");
      clearDraft();
      router.replace("/kitchen"); router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save. Try again."); setBusy(false); }
  }

  return (
    <div className="min-h-[100dvh] w-full" style={{ background: SURFACE, backgroundImage: DOTS, backgroundSize: "13px 13px", color: INK }}>
      <div className="relative mx-auto flex w-full max-w-md flex-col px-6" style={{ minHeight: "100dvh", paddingTop: "calc(env(safe-area-inset-top,0px) + 18px)", paddingBottom: "calc(env(safe-area-inset-bottom,0px) + 26px)" }}>
        <div className="flex items-center justify-between">
          <span style={{ fontFamily: DISP, fontWeight: 700, fontSize: 22, color: INK }}>
            Marco<span style={{ color: TOMATO }}>.</span>
          </span>
        </div>

        {error && <div role="alert" className="mt-4 rounded-xl bg-white p-4" style={{ border: `2px solid ${INK}` }}>{error}{!ready && <button className="mt-2 block underline" onClick={() => { setError(""); setReload(v => v + 1); }}>Retry</button>}</div>}
        {!ready && !error && <p role="status" className="mt-8" style={{ fontFamily: HAND, fontSize: 17, color: TOMATO }}>getting your kitchen ready…</p>}

        {ready && (
          <form onSubmit={finish} className="flex flex-1 flex-col">
            <div className="flex flex-1 flex-col justify-center">
              <div
                className="flex items-center justify-center"
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 22,
                  background: LIME,
                  border: `2.5px solid ${INK}`,
                  boxShadow: `4px 5px 0 ${INK}`,
                  transform: "rotate(-4deg)",
                  marginBottom: 18,
                }}
              >
                <TomatoMascot state="thriving" size={56} greeting />
              </div>

              {draft && savings && (
                <div style={{ marginBottom: 14 }}>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      background: BUTTER,
                      color: INK,
                      fontFamily: DISP,
                      fontWeight: 700,
                      fontSize: 13,
                      padding: "5px 12px",
                      borderRadius: 99,
                      border: `2px solid ${INK}`,
                      boxShadow: `2px 3px 0 ${INK}`,
                      transform: "rotate(-1.2deg)",
                    }}
                  >
                    <span>Goal: {draft.weeklyTarget} nights/wk</span>
                    <span style={{ opacity: 0.45 }}>·</span>
                    <span>~{formatMoney(savings.yearlySaved)}/yr saved</span>
                  </span>
                </div>
              )}

              <h1 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 34, lineHeight: 1.03, color: INK }}>
                Whose kitchen is this?
              </h1>
              <svg width="150" height="11" viewBox="0 0 150 11" fill="none" aria-hidden className="block" style={{ marginTop: 3 }}><path d="M2 7 C 26 2, 50 10, 76 6 S 128 2, 148 6" stroke={TOMATO} strokeWidth="3.5" strokeLinecap="round" /></svg>

              <label className="block" style={{ marginTop: 24, fontFamily: DISP, fontWeight: 700, fontSize: 16, color: INK }}>
                First name
                <input
                  autoFocus
                  autoComplete="given-name"
                  placeholder="e.g. Alex"
                  required
                  maxLength={60}
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="block w-full"
                  style={{
                    marginTop: 9,
                    background: PAPER,
                    border: `2.5px solid ${INK}`,
                    borderRadius: 14,
                    padding: "14px 16px",
                    fontFamily: SANS,
                    fontSize: 17,
                    color: INK,
                    boxShadow: "3px 3px 0 rgba(23,20,16,0.12)",
                    outline: "none",
                  }}
                />
              </label>

              <p style={{ fontFamily: SANS, fontSize: 13.5, color: INK_SOFT, marginTop: 12, lineHeight: 1.4 }}>
                Next up: lock in your first recipe &amp; auto-built grocery list in 60 seconds.
              </p>
            </div>

            <button
              disabled={busy || !name.trim()}
              className="w-full transition-transform active:scale-[0.98] disabled:opacity-50"
              style={{
                background: TOMATO,
                color: PAPER,
                fontFamily: DISP,
                fontWeight: 700,
                fontSize: 18,
                padding: "16px 0",
                borderRadius: 16,
                border: `2.5px solid ${INK}`,
                boxShadow: `4px 5px 0 ${INK}`,
              }}
            >
              {busy ? "Opening your kitchen…" : "Open my kitchen →"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
