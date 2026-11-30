import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB per screenshot
const MAX_SCREENSHOTS = 4;
const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
]);

export interface SavedBugReport {
  id: string;
  user_id: string;
  user_email: string | null;
  display_name: string | null;
  category: string;
  page: string | null;
  description: string;
  screenshots: string[];
  user_agent: string | null;
  viewport: string | null;
  status: "open" | "reviewed" | "fixed";
  created_at: string;
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createAdminClient();
  const [{ data: tableRows, error: tableErr }, { data: prefs }] = await Promise.all([
    admin
      .from("bug_reports")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20),
    admin
      .from("user_preferences")
      .select("taste_profile")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  const tp = (prefs?.taste_profile as Record<string, unknown> | null) ?? {};
  const fallbackReports = Array.isArray(tp.bug_reports) ? (tp.bug_reports as SavedBugReport[]) : [];

  const merged = new Map<string, SavedBugReport>();
  if (!tableErr && Array.isArray(tableRows)) {
    for (const r of tableRows as SavedBugReport[]) merged.set(r.id, r);
  }
  for (const r of fallbackReports) {
    if (r?.id && !merged.has(r.id)) merged.set(r.id, r);
  }

  const reports = [...merged.values()].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
  );

  return NextResponse.json(
    { reports },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const contentType = request.headers.get("content-type") || "";
    let description = "";
    let category = "broken";
    let page: string | null = null;
    let viewport: string | null = null;
    const files: File[] = [];

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      description = String(form.get("description") ?? "").trim();
      category = String(form.get("category") ?? "broken").trim() || "broken";
      page = String(form.get("page") ?? "").trim() || null;
      viewport = String(form.get("viewport") ?? "").trim() || null;

      for (const entry of form.getAll("screenshots")) {
        if (entry instanceof File && entry.size > 0) {
          files.push(entry);
        }
      }
    } else {
      const body = await request.json().catch(() => ({}));
      description = String(body.description ?? "").trim();
      category = String(body.category ?? "broken").trim() || "broken";
      page = typeof body.page === "string" && body.page.trim() ? body.page.trim() : null;
      viewport = typeof body.viewport === "string" && body.viewport.trim() ? body.viewport.trim() : null;
    }

    if (description.length < 4) {
      return NextResponse.json(
        { error: "Please add a short description of the bug." },
        { status: 400 }
      );
    }
    if (description.length > 2500) {
      description = description.slice(0, 2500);
    }
    if (files.length > MAX_SCREENSHOTS) {
      return NextResponse.json(
        { error: `You can attach up to ${MAX_SCREENSHOTS} screenshots.` },
        { status: 400 }
      );
    }

    for (const f of files) {
      if (f.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: `"${f.name}" is over 5MB. Please pick a smaller image.` },
          { status: 400 }
        );
      }
      if (f.type && !ALLOWED_MIME.has(f.type.toLowerCase())) {
        return NextResponse.json(
          { error: `"${f.name}" must be an image (PNG, JPG, WebP, or GIF).` },
          { status: 400 }
        );
      }
    }

    const admin = createAdminClient();

    // Upload all attached screenshots in parallel to Supabase Storage (feed-images bucket)
    const screenshotUrls: string[] = [];
    if (files.length > 0) {
      const uploaded = await Promise.all(
        files.map(async (file) => {
          const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
          const path = `bug-reports/${user.id}/${Date.now()}-${randomBytes(4).toString("hex")}.${ext}`;
          const buffer = Buffer.from(await file.arrayBuffer());
          const { error: uploadErr } = await admin.storage
            .from("feed-images")
            .upload(path, buffer, {
              contentType: file.type || "image/png",
              upsert: false,
            });
          if (uploadErr) {
            throw new Error(`Screenshot upload failed: ${uploadErr.message}`);
          }
          const {
            data: { publicUrl },
          } = admin.storage.from("feed-images").getPublicUrl(path);
          return publicUrl;
        })
      );
      screenshotUrls.push(...uploaded);
    }

    const [{ data: profile }, { data: prefs }] = await Promise.all([
      admin.from("user_profiles").select("display_name").eq("user_id", user.id).maybeSingle(),
      admin.from("user_preferences").select("taste_profile").eq("user_id", user.id).maybeSingle(),
    ]);

    const report: SavedBugReport = {
      id: `bug_${Date.now().toString(36)}_${randomBytes(3).toString("hex")}`,
      user_id: user.id,
      user_email: user.email ?? null,
      display_name: profile?.display_name ?? null,
      category,
      page,
      description,
      screenshots: screenshotUrls,
      user_agent: request.headers.get("user-agent") ?? null,
      viewport,
      status: "open",
      created_at: new Date().toISOString(),
    };

    // 1. Try dedicated bug_reports table if migrated
    const { error: tableErr } = await admin.from("bug_reports").insert({
      id: report.id,
      user_id: report.user_id,
      user_email: report.user_email,
      display_name: report.display_name,
      category: report.category,
      page: report.page,
      description: report.description,
      screenshots: report.screenshots,
      user_agent: report.user_agent,
      viewport: report.viewport,
      status: report.status,
      created_at: report.created_at,
    });

    // 2. Always persist into user_preferences.taste_profile.bug_reports as well so
    //    reports are guaranteed saved in Postgres even without a separate SQL migration.
    const tp = { ...((prefs?.taste_profile as Record<string, unknown> | null) ?? {}) };
    const existing = Array.isArray(tp.bug_reports) ? (tp.bug_reports as SavedBugReport[]) : [];
    tp.bug_reports = [report, ...existing].slice(0, 25);

    const { error: prefErr } = await admin
      .from("user_preferences")
      .upsert(
        { user_id: user.id, taste_profile: tp, updated_at: new Date().toISOString() },
        { onConflict: "user_id" }
      );

    if (tableErr && prefErr) {
      throw new Error("Could not save bug report to database.");
    }

    return NextResponse.json({ report }, { status: 201 });
  } catch (err) {
    console.error("Bug report POST error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to submit bug report." },
      { status: 500 }
    );
  }
}
