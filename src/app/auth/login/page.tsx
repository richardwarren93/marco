"use client";

import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import {
  INK, TOMATO, LIME, DISP, HAND, SANS,
  AuthShell, Wordmark, Squiggle, Highlight, MascotCard,
  inkBtn, inputStyle,
} from "@/components/auth/AuthChrome";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const supabase = createClient();

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      setError(error.message);
      setLoading(false);
    } else {
      // Check if onboarding is completed and set cookie for middleware
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: profile } = await supabase
          .from("user_profiles")
          .select("onboarding_completed")
          .eq("user_id", user.id)
          .single();
        if (profile?.onboarding_completed) {
          document.cookie = "marco_onboarded=1; path=/; max-age=31536000; SameSite=Lax";
        }
      }
      router.push("/onboarding"); // Check setup before entering the app.
      router.refresh();
    }
  }

  return (
    <AuthShell>
      <div className="flex justify-center" style={{ paddingTop: "calc(env(safe-area-inset-top,0px) + 22px)" }}><Wordmark size={24} /></div>

      <div className="flex-1 w-full mx-auto px-6 pt-[26px] sm:pt-0 sm:pb-12 sm:flex sm:flex-col sm:justify-center" style={{ maxWidth: 400 }}>
        <div className="flex items-center gap-3">
          <MascotCard size={74} bg={LIME} rot={-6} />
          <div>
            <h1 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 32, color: INK, lineHeight: 1.0 }}>Welcome <Highlight color={LIME}>back</Highlight></h1>
            <Squiggle w={150} />
          </div>
        </div>

        <form onSubmit={handleLogin} className="space-y-4" style={{ marginTop: 26 }}>
          {error && <div role="alert" style={{ background: "#fff", border: `2.5px solid ${INK}`, borderRadius: 12, padding: 12, color: TOMATO, fontFamily: DISP, fontWeight: 700, fontSize: 14, boxShadow: `3px 3px 0 ${INK}`, transform: "rotate(-0.4deg)" }}>{error}</div>}

          <label className="block" style={{ fontFamily: DISP, fontWeight: 700, fontSize: 14, color: INK }}>Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus placeholder="you@example.com" className="block w-full" style={inputStyle} />
          </label>

          <div>
            <div className="flex items-baseline justify-between">
              <span style={{ fontFamily: DISP, fontWeight: 700, fontSize: 14, color: INK }}>Password</span>
              <Link href="/auth/reset-password" style={{ fontFamily: HAND, fontSize: 15, color: TOMATO }}>forgot it?</Link>
            </div>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="••••••••" className="block w-full" style={inputStyle} />
          </div>

          <button type="submit" disabled={loading} className="w-full active:scale-[0.98] transition-transform disabled:opacity-50" style={inkBtn}>{loading ? "Signing in…" : "Sign in →"}</button>
        </form>

        <p className="text-center" style={{ fontFamily: SANS, fontSize: 14, color: "#675B4E", marginTop: 22 }}>
          Don&apos;t have an account? <Link href="/auth/signup" style={{ fontWeight: 700, color: TOMATO }}>Sign up</Link>
        </p>
      </div>
    </AuthShell>
  );
}
