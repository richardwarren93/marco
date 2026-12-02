"use client";

import { useEffect, useState } from "react";
import { parseSocialVideoEmbed } from "@/lib/social-embed";
import { CREAM, DISPLAY, INK, INK_SOFT, PAPER, TOMATO } from "@/lib/theme";

interface SocialVideoModalProps {
  url: string;
  title: string;
  onClose: () => void;
}

export default function SocialVideoModal({
  url,
  title,
  onClose,
}: SocialVideoModalProps) {
  const info = parseSocialVideoEmbed(url);
  const [embedUrl, setEmbedUrl] = useState<string | null>(info?.embedUrl ?? null);
  const [resolving, setResolving] = useState<boolean>(!!info?.needsResolve);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [resolveFailed, setResolveFailed] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!info?.needsResolve) return;
    let cancelled = false;

    fetch("/api/recipes/resolve-embed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.embedUrl) {
          setEmbedUrl(data.embedUrl);
        } else {
          setResolveFailed(true);
        }
      })
      .catch(() => {
        if (!cancelled) setResolveFailed(true);
      })
      .finally(() => {
        if (!cancelled) setResolving(false);
      });

    return () => {
      cancelled = true;
    };
  }, [info?.needsResolve, url]);

  const isVertical = info?.aspect === "vertical";
  const label = info?.label || "Original video";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Watch ${title}`}
      className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-5"
      style={{ background: "rgba(23,20,16,0.72)", backdropFilter: "blur(5px)" }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full overflow-hidden flex flex-col"
        style={{
          maxWidth: isVertical ? 410 : 680,
          maxHeight: "90dvh",
          background: PAPER,
          borderRadius: 20,
          border: `2.5px solid ${INK}`,
          boxShadow: `6px 7px 0 ${INK}`,
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between gap-3 px-4 py-3"
          style={{ borderBottom: `2px solid ${INK}`, background: CREAM }}
        >
          <div className="min-w-0 flex-1">
            <p
              className="text-[14px] truncate"
              style={{ color: INK, fontFamily: DISPLAY, fontWeight: 700 }}
            >
              {label}
            </p>
            <p className="text-[11.5px] truncate" style={{ color: INK_SOFT }}>
              {title}
            </p>
          </div>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1.5 text-[11.5px] font-bold shrink-0 inline-flex items-center gap-1 active:scale-95 transition-transform"
            style={{
              background: PAPER,
              color: INK,
              border: `2px solid ${INK}`,
              borderRadius: 99,
            }}
          >
            Open
            <svg
              className="w-3 h-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
              />
            </svg>
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close video"
            className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 active:scale-90 transition-transform"
            style={{ background: PAPER, color: INK, border: `2px solid ${INK}` }}
          >
            <svg
              className="w-4 h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.4}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Player body */}
        <div
          className="relative w-full bg-black overflow-hidden"
          style={{
            aspectRatio: isVertical ? "9 / 15" : "16 / 9",
            maxHeight: "72dvh",
          }}
        >
          {(resolving || (embedUrl && !iframeLoaded)) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 text-white/85 pointer-events-none z-10">
              <div className="w-8 h-8 rounded-full border-2 border-white/80 border-t-transparent animate-spin" />
              <p className="text-xs font-medium">Loading {label}…</p>
            </div>
          )}

          {embedUrl ? (
            <iframe
              src={embedUrl}
              title={title}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              onLoad={() => setIframeLoaded(true)}
            />
          ) : !resolving ? (
            <div
              className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-center"
              style={{ background: CREAM }}
            >
              <p
                className="text-sm font-bold"
                style={{ color: INK, fontFamily: DISPLAY }}
              >
                {resolveFailed
                  ? "This video can't be embedded directly."
                  : "Inline preview isn't available for this link."}
              </p>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 text-sm font-bold active:scale-95 transition-transform"
                style={{
                  background: TOMATO,
                  color: PAPER,
                  fontFamily: DISPLAY,
                  border: `2px solid ${INK}`,
                  borderRadius: 12,
                  boxShadow: `3px 3px 0 ${INK}`,
                }}
              >
                Open original post ↗
              </a>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
