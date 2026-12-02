import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { extractTikTokId } from "@/lib/social-embed";

const ALLOWED_TIKTOK_HOSTS = new Set([
  "tiktok.com",
  "www.tiktok.com",
  "m.tiktok.com",
  "vm.tiktok.com",
  "vt.tiktok.com",
]);

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const rawUrl = typeof body?.url === "string" ? body.url.trim() : "";
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
    }

    if (
      parsed.protocol !== "https:" ||
      !ALLOWED_TIKTOK_HOSTS.has(parsed.hostname.toLowerCase())
    ) {
      return NextResponse.json(
        { error: "Unsupported host for embed resolution" },
        { status: 400 }
      );
    }

    const directId = extractTikTokId(parsed.toString());
    if (directId) {
      return NextResponse.json({
        embedUrl: `https://www.tiktok.com/player/v1/${directId}?music_info=1&description=1`,
        resolvedUrl: parsed.toString(),
      });
    }

    const resp = await fetch(parsed.toString(), {
      method: "HEAD",
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      },
      signal: AbortSignal.timeout(6000),
    });

    const finalUrl = resp.url || parsed.toString();
    const videoId = extractTikTokId(finalUrl);
    if (!videoId) {
      return NextResponse.json(
        { embedUrl: null, resolvedUrl: finalUrl },
        { status: 200 }
      );
    }

    return NextResponse.json({
      embedUrl: `https://www.tiktok.com/player/v1/${videoId}?music_info=1&description=1`,
      resolvedUrl: finalUrl,
    });
  } catch (err) {
    console.error("Resolve embed error:", err);
    return NextResponse.json(
      { error: "Could not resolve video link" },
      { status: 500 }
    );
  }
}
