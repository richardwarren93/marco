export type SourcePlatform = "instagram" | "tiktok" | "youtube" | "other";

export interface SocialEmbedInfo {
  platform: SourcePlatform;
  label: string;
  embedUrl: string | null;
  aspect: "vertical" | "landscape";
  /** True when the URL is a shortened TikTok link that must be resolved to get its video ID. */
  needsResolve: boolean;
  /** True when this URL is a social video we can play inside the in-app modal. */
  isVideo: boolean;
}

function safeParseHttpUrl(raw: string | null | undefined): URL | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function extractYouTubeId(url: string): string | null {
  let m = url.match(/youtu\.be\/([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  m = url.match(/[?&]v=([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  m = url.match(/(?:shorts|embed)\/([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  return null;
}

export function extractTikTokId(url: string): string | null {
  const m = url.match(/\/(?:video|photo)\/(\d{10,25})/);
  return m ? m[1] : null;
}

export function parseSocialVideoEmbed(
  rawUrl: string | null | undefined
): SocialEmbedInfo | null {
  const parsed = safeParseHttpUrl(rawUrl);
  if (!parsed) return null;

  const url = parsed.toString();
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");

  // YouTube (standard + Shorts)
  if (
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "youtu.be"
  ) {
    const id = extractYouTubeId(url);
    const isShorts = url.includes("/shorts/");
    return {
      platform: "youtube",
      label: isShorts ? "YouTube Shorts" : "YouTube",
      embedUrl: id
        ? `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1`
        : null,
      aspect: isShorts ? "vertical" : "landscape",
      needsResolve: false,
      isVideo: !!id,
    };
  }

  // TikTok (canonical + short share links)
  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
    const id = extractTikTokId(url);
    if (id) {
      return {
        platform: "tiktok",
        label: "TikTok",
        embedUrl: `https://www.tiktok.com/player/v1/${id}?music_info=1&description=1`,
        aspect: "vertical",
        needsResolve: false,
        isVideo: true,
      };
    }
    const isShortLink =
      parsed.pathname.startsWith("/t/") ||
      host === "vm.tiktok.com" ||
      host === "vt.tiktok.com";
    return {
      platform: "tiktok",
      label: "TikTok",
      embedUrl: null,
      aspect: "vertical",
      needsResolve: isShortLink,
      isVideo: isShortLink,
    };
  }

  // Instagram (Reels, Posts, IGTV)
  if (host === "instagram.com" || host === "m.instagram.com") {
    const m = parsed.pathname.match(/^\/(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/);
    if (m) {
      const type = m[1] === "reels" ? "reel" : m[1];
      const code = m[2];
      return {
        platform: "instagram",
        label: type === "p" ? "Instagram" : "Instagram Reel",
        embedUrl: `https://www.instagram.com/${type}/${code}/embed/`,
        aspect: "vertical",
        needsResolve: false,
        isVideo: true,
      };
    }
    return {
      platform: "instagram",
      label: "Instagram",
      embedUrl: null,
      aspect: "vertical",
      needsResolve: false,
      isVideo: false,
    };
  }

  return {
    platform: "other",
    label: host,
    embedUrl: null,
    aspect: "landscape",
    needsResolve: false,
    isVideo: false,
  };
}

export function getSourceDisplayLabel(
  rawUrl: string | null | undefined,
  fallbackPlatform?: string | null
): string {
  const info = parseSocialVideoEmbed(rawUrl);
  if (info?.label) return info.label;
  if (fallbackPlatform && fallbackPlatform !== "other") {
    return fallbackPlatform.charAt(0).toUpperCase() + fallbackPlatform.slice(1);
  }
  return "Original recipe";
}
