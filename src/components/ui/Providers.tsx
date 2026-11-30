"use client";

import { SWRConfig, mutate } from "swr";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { ToastProvider } from "./Toast";
import BadgeChecker from "@/components/gamification/BadgeChecker";
import PushNotificationManager from "@/components/push/PushNotificationManager";
import PurchasesManager from "@/components/purchases/PurchasesManager";
import PendingInvites from "@/components/people/PendingInvites";

export default function Providers({ children }: { children: React.ReactNode }) {
  const identity = useRef<string | null>(null);
  useEffect(() => {
    const { data: { subscription } } = createClient().auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => {
      const next = session?.user.id ?? "signed-out";
      if (identity.current !== null && identity.current !== next) void mutate(() => true, undefined, { revalidate: false });
      identity.current = next;
    });
    return () => subscription.unsubscribe();
  }, []);
  return (
    <SWRConfig
      value={{
        revalidateOnFocus: false,
        revalidateOnReconnect: false,
        dedupingInterval: 15000,
        keepPreviousData: true,
        errorRetryCount: 2,
        shouldRetryOnError: (err: { status?: number }) => (err?.status ?? 500) >= 500,
        fetcher: async (url: string) => {
          const r = await fetch(url);
          if (!r.ok) {
            const err = new Error(`Request failed: ${r.status}`) as Error & { status?: number };
            err.status = r.status;
            throw err;
          }
          return r.json();
        },
      }}
    >
      {/* Reduce Motion is honoured by the MotionConfig that now sits with the
          animations themselves (ToastLayer, AppChromeInner) — keeping it here
          meant importing motion into every route that never animates. */}
      <ToastProvider>
        <BadgeChecker />
        <PendingInvites />
        <PushNotificationManager />
        <PurchasesManager />
        {children}
      </ToastProvider>
    </SWRConfig>
  );
}
