import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Singleton admin client using service role key — bypasses RLS.
// Reusing one instance avoids re-creating GoTrue/PostgREST scaffolding on every
// API route invocation. Only use in server-side API routes after verifying user auth.
let adminClient: SupabaseClient | null = null;

export function createAdminClient(): SupabaseClient {
  if (!adminClient) {
    adminClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      }
    );
  }
  return adminClient;
}
