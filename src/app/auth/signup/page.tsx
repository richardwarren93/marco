"use client";

import { createClient } from "@/lib/supabase/client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { signInWithApple } from "@/lib/appleAuth";
import dynamic from "next/dynamic";
import { INK_SOFT } from "@/lib/theme";
import {
  estimateSavings,
  formatMoney,
  loadDraft,
  type OnboardingDraft,
} from "@/lib/onboarding-draft";
import {
  INK, PAPER, TOMATO, LIME, BUTTER, DISP, HAND, SANS,
  AuthShell, Wordmark, Squiggle, Sticker, Highlight, MascotCard,
  inkBtn, tomatoBtn, paperBtn, inputStyle,
} from "@/components/auth/AuthChrome";

// The interactive savings & goal tour loads on tap so the initial landing paints fast.
const OnboardingTour = dynamic(() => import("@/components/onboarding/OnboardingTour"), { ssr: false });

function BackBtn({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label="Back" style={{ fontFamily: HAND, fontSize: 17, color: INK, background: "none", border: "none" }}>
      ‹ back
    </button>
  );
}

function ErrorNote({ error }: { error: string }) {
  if (!error) return null;
  return (
    <div role="alert" style={{ background: "#fff", border: `2.5px solid ${INK}`, borderRadius: 12, padding: 12, color: TOMATO, fontFamily: DISP, fontWeight: 700, fontSize: 14, boxShadow: `3px 3px 0 ${INK}`, transform: "rotate(-0.4deg)" }}>
      {error}
    </div>
  );
}

function PlanBadge({ weeklyTarget, yearlySaved }: { weeklyTarget: number; yearlySaved: number }) {
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        background: LIME,
        color: INK,
        fontFamily: DISP,
        fontWeight: 700,
        fontSize: 13,
        padding: "5px 12px",
        borderRadius: 99,
        border: `2px solid ${INK}`,
        boxShadow: `2px 3px 0 ${INK}`,
        transform: "rotate(-1.5deg)",
      }}
    >
      <span>🍅 {weeklyTarget} nights/wk</span>
      <span style={{ opacity: 0.45 }}>·</span>
      <span>Save ~{formatMoney(yearlySaved)}/yr</span>
    </div>
  );
}

export default function SignupPage() {
  const [mode, setMode] = useState<"welcome" | "tour" | "choose" | "email">("welcome");
  const [draft, setDraft] = useState<OnboardingDraft | null>(() => loadDraft());
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const router = useRouter();
  const supabase = createClient();

  const savings = draft ? estimateSavings(draft) : null;

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    if (!agreedToTerms) { setError("Please agree to the Terms and Privacy Policy"); return; }
    setError(""); setLoading(true);
    const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth/callback` } });
    if (error) { setError(error.message); setLoading(false); }
    else if (data.user && data.user.identities?.length === 0) { setError("This email already has an account. Please sign in instead."); setLoading(false); }
    else if (data.session) { router.push("/onboarding"); router.refresh(); }
    else { setSuccess(true); setLoading(false); }
  }

  // Native Sign in with Apple (iOS) with a web-OAuth fallback.
  async function handleAppleSignIn() {
    setError(""); setLoading(true);
    const result = await signInWithApple(supabase);
    if (result.usedWebFallback) return;
    if (!result.ok) { if (result.error) setError(result.error); setLoading(false); return; }
    router.push("/onboarding"); router.refresh();
  }

  // ── Success ────────────────────────────────────────────────────────────────
  if (success) {
    return (
      <AuthShell>
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <MascotCard size={118} bg={BUTTER} />
          <h1 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 32, color: INK, marginTop: 22 }}>Check your email!</h1>
          <Squiggle w={170} />
          <p style={{ fontFamily: SANS, fontSize: 15, color: INK_SOFT, marginTop: 14, lineHeight: 1.5, maxWidth: 320 }}>We sent a confirmation link to <b style={{ color: INK }}>{email}</b></p>
          <Link href="/auth/login" className="inline-block active:scale-[0.98] transition-transform" style={{ ...tomatoBtn, padding: "14px 26px", marginTop: 24 }}>Back to sign in</Link>
        </div>
      </AuthShell>
    );
  }

  // ── Interactive Savings & Goal Funnel (pre-auth) ───────────────────────────
  if (mode === "tour") {
    return (
      <OnboardingTour
        onDone={(d) => {
          setDraft(d);
          setError("");
          setMode("choose");
        }}
      />
    );
  }

  // ── Email form ─────────────────────────────────────────────────────────────
  if (mode === "email") {
    return (
      <AuthShell>
        <div className="flex items-center justify-between px-5" style={{ paddingTop: "calc(env(safe-area-inset-top,0px) + 18px)" }}>
          <BackBtn onClick={() => { setMode("choose"); setError(""); }} /><Wordmark size={20} /><span style={{ width: 44 }} />
        </div>
        <div className="flex-1 w-full mx-auto px-6" style={{ maxWidth: 400, paddingTop: 18 }}>
          {draft && savings && <div style={{ marginBottom: 14 }}><PlanBadge weeklyTarget={draft.weeklyTarget} yearlySaved={savings.yearlySaved} /></div>}
          <h1 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 32, color: INK }}>Save your <Highlight color={LIME}>kitchen</Highlight></h1>
          <Squiggle w={160} />
          <form onSubmit={handleSignup} className="space-y-4" style={{ marginTop: 22 }}>
            <ErrorNote error={error} />
            <label className="block" style={{ fontFamily: DISP, fontWeight: 700, fontSize: 14, color: INK }}>Email
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus placeholder="you@example.com" className="block w-full" style={inputStyle} />
            </label>
            <label className="block" style={{ fontFamily: DISP, fontWeight: 700, fontSize: 14, color: INK }}>Password
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} placeholder="at least 6 characters" className="block w-full" style={inputStyle} />
            </label>
            <div className="flex items-start gap-3 pt-1">
              <button type="button" onClick={() => { setAgreedToTerms(!agreedToTerms); setError(""); }} aria-label="Agree to terms" className="flex items-center justify-center flex-shrink-0" style={{ width: 24, height: 24, borderRadius: 7, border: `2.5px solid ${INK}`, background: agreedToTerms ? LIME : "#fff", marginTop: 1, boxShadow: `2px 2px 0 ${INK}` }}>
                {agreedToTerms && <svg className="w-3.5 h-3.5" style={{ color: INK }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>}
              </button>
              <p style={{ fontFamily: SANS, fontSize: 12.5, color: "#675B4E", lineHeight: 1.4 }}>I&apos;ve read and agree with the <Link href="/terms" target="_blank" style={{ fontWeight: 700, color: INK, textDecoration: "underline" }}>Terms</Link> and <Link href="/privacy" target="_blank" style={{ fontWeight: 700, color: INK, textDecoration: "underline" }}>Privacy Policy</Link></p>
            </div>
            <button type="submit" disabled={loading} className="w-full active:scale-[0.98] transition-transform disabled:opacity-50" style={inkBtn}>
              {loading ? "Creating your kitchen…" : savings ? `Unlock my ${formatMoney(savings.yearlySaved)}/yr plan →` : "Create account →"}
            </button>
          </form>
          <p className="text-center" style={{ fontFamily: SANS, fontSize: 14, color: "#675B4E", marginTop: 20 }}>Already have an account? <Link href="/auth/login" style={{ fontWeight: 700, color: TOMATO }}>Sign in</Link></p>
        </div>
      </AuthShell>
    );
  }

  // ── Auth picker ────────────────────────────────────────────────────────────
  if (mode === "choose") {
    return (
      <AuthShell>
        <div className="flex items-center justify-between px-5" style={{ paddingTop: "calc(env(safe-area-inset-top,0px) + 18px)" }}>
          <BackBtn onClick={() => { setMode("tour"); setError(""); }} /><Wordmark size={20} /><span style={{ width: 44 }} />
        </div>
        <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
          <MascotCard size={114} rot={-5} />
          {draft && savings && <div style={{ marginTop: 18 }}><PlanBadge weeklyTarget={draft.weeklyTarget} yearlySaved={savings.yearlySaved} /></div>}
          <h1 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 33, color: INK, marginTop: 14, lineHeight: 1.04 }}>
            Save your <Highlight color={BUTTER}>kitchen plan</Highlight>
          </h1>
          <Squiggle w={170} />
          <p style={{ fontFamily: SANS, fontSize: 14, color: INK_SOFT, marginTop: 10, maxWidth: 290, lineHeight: 1.4 }}>
            Free to start. Your recipes, meal plan, and grocery list stay in sync across devices.
          </p>
        </div>
        <div className="w-full mx-auto px-6 space-y-3" style={{ maxWidth: 400, paddingBottom: 34 }}>
          <ErrorNote error={error} />
          <button onClick={() => { setError(""); setMode("email"); }} className="w-full active:scale-[0.98] transition-transform" style={inkBtn}>Continue with Email</button>
          <button onClick={handleAppleSignIn} disabled={loading} className="w-full flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-50" style={paperBtn}>
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill={INK}><path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" /></svg>
            Continue with Apple
          </button>
          <p className="text-center" style={{ fontFamily: SANS, fontSize: 14, color: "#675B4E", paddingTop: 2 }}>Already have an account? <Link href="/auth/login" style={{ fontWeight: 700, color: TOMATO }}>Sign in</Link></p>
        </div>
      </AuthShell>
    );
  }

  // ── Welcome — Cook more. Spend way less. ───────────────────────────────────
  return (
    <AuthShell density="full">
      <div className="flex justify-center" style={{ paddingTop: "calc(env(safe-area-inset-top,0px) + 22px)" }}><Wordmark size={26} /></div>
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <div className="relative" style={{ marginBottom: 8 }}>
          <MascotCard size={146} rot={-4} />
          {/* handwritten callout + doodle arrow pointing at the tomato */}
          <span style={{ position: "absolute", top: -6, right: -92, fontFamily: HAND, fontWeight: 700, fontSize: 17, color: INK, transform: "rotate(6deg)", width: 88, textAlign: "left", lineHeight: 1.05 }}>your kitchen buddy</span>
          <svg aria-hidden width="58" height="44" viewBox="0 0 60 46" fill="none" style={{ position: "absolute", top: 20, right: -28 }}>
            <path d="M56 6 C 40 2, 16 10, 6 34" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
            <path d="M6 34 l10 -4 M6 34 l3 -11" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
          </svg>
          {/* money-saved receipt badge anchored cleanly on mascot */}
          <span
            style={{
              position: "absolute",
              bottom: -14,
              left: -26,
              background: BUTTER,
              color: INK,
              fontFamily: DISP,
              fontWeight: 700,
              fontSize: 13.5,
              padding: "4px 11px",
              borderRadius: 99,
              border: `2.5px solid ${INK}`,
              boxShadow: `3px 3px 0 ${INK}`,
              transform: "rotate(-7deg)",
              whiteSpace: "nowrap",
            }}
          >
            save $2,400+/yr
          </span>
        </div>

        <h1 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 41, lineHeight: 1.02, letterSpacing: "-0.015em", color: INK, marginTop: 32, maxWidth: 350 }}>
          Cook more.<br />
          <Highlight color={LIME}>Spend way less.</Highlight>
        </h1>

        <div style={{ position: "relative", marginTop: 22 }}>
          <Sticker bg={TOMATO} color={PAPER} font={HAND} size={13.5} rot={-1.8} style={{ position: "static", display: "inline-block", padding: "5px 11px" }}>
            text recipes · save from socials · plan &amp; shop 🍅
          </Sticker>
          <div style={{ fontFamily: HAND, fontSize: 16, color: INK, opacity: 0.78, marginTop: 10 }}>
            shared with your household &amp; close friends
          </div>
        </div>
      </div>

      <div className="w-full mx-auto px-6" style={{ maxWidth: 400, paddingBottom: 34 }}>
        <button onClick={() => { setError(""); setMode("tour"); }} className="w-full active:scale-[0.98] transition-transform" style={tomatoBtn}>
          See what you&apos;d save →
        </button>
        <Link href="/auth/login" className="block text-center" style={{ fontFamily: DISP, fontWeight: 700, fontSize: 15, color: INK, paddingTop: 16 }}>
          I already have an account
        </Link>
      </div>
    </AuthShell>
  );
}
