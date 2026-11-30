"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import useSWR from "swr";
import { apiFetcher } from "@/lib/hooks/use-data";
import { useToast } from "@/components/ui/Toast";
import { PRESS, SPRING_SHEET, SPRING_STICKER } from "@/lib/motion";
import { BUTTER, CREAM_WARM, DISPLAY, HAND, INK, INK_SOFT, LIME, MONO, PAPER, TOMATO } from "@/lib/theme";
import type { SavedBugReport } from "@/app/api/bug-reports/route";

const DISP = DISPLAY;
const SANS = "system-ui, -apple-system, sans-serif";

const CATEGORIES = [
  { id: "broken", label: "Something broke", emoji: "🐛" },
  { id: "visual", label: "Visual glitch", emoji: "🎨" },
  { id: "slow", label: "Feels slow", emoji: "🐢" },
  { id: "idea", label: "Feature idea", emoji: "💡" },
] as const;

interface PendingFile {
  file: File;
  previewUrl: string;
}

export default function ReportBugSheet({ onClose }: { onClose: () => void }) {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [category, setCategory] = useState<string>("broken");
  const [pageArea, setPageArea] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [attachments, setAttachments] = useState<PendingFile[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [showHistory, setShowHistory] = useState(false);

  const { data: historyData, mutate: mutateHistory } = useSWR<{ reports: SavedBugReport[] }>(
    "/api/bug-reports",
    apiFetcher,
    { revalidateOnFocus: false }
  );
  const pastReports = historyData?.reports ?? [];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    return () => {
      for (const a of attachments) URL.revokeObjectURL(a.previewUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleFilesSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!chosen.length) return;
    setError("");

    const remaining = 4 - attachments.length;
    if (remaining <= 0) {
      setError("You can attach up to 4 screenshots per report.");
      return;
    }

    const next: PendingFile[] = [];
    for (const file of chosen.slice(0, remaining)) {
      if (file.size > 5 * 1024 * 1024) {
        setError(`"${file.name}" is over 5MB — please choose a smaller image.`);
        continue;
      }
      next.push({ file, previewUrl: URL.createObjectURL(file) });
    }
    if (next.length) setAttachments((prev) => [...prev, ...next]);
  }

  function removeAttachment(idx: number) {
    setAttachments((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (description.trim().length < 4) {
      setError("Tell us briefly what happened (at least 4 characters).");
      return;
    }
    if (submitting) return;

    setSubmitting(true);
    setError("");
    try {
      const form = new FormData();
      form.append("category", category);
      form.append("description", description.trim());
      if (pageArea.trim()) form.append("page", pageArea.trim());
      if (typeof window !== "undefined") {
        form.append("viewport", `${window.innerWidth}x${window.innerHeight}`);
      }
      for (const att of attachments) {
        form.append("screenshots", att.file);
      }

      const res = await fetch("/api/bug-reports", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not submit bug report.");

      // Clean up previews & reset form
      for (const a of attachments) URL.revokeObjectURL(a.previewUrl);
      setAttachments([]);
      setDescription("");
      setPageArea("");
      void mutateHistory(
        { reports: [data.report as SavedBugReport, ...pastReports] },
        { revalidate: false }
      );

      showToast("🐛 Bug report saved — thanks for helping make Marco better!", {
        variant: "success",
        duration: 3600,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit bug report.");
    } finally {
      setSubmitting(false);
    }
  }

  const modal = (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Report a bug"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16 }}
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4"
      style={{ background: "rgba(23,20,16,0.68)", backdropFilter: "blur(5px)" }}
    >
      <motion.div
        onClick={(e) => e.stopPropagation()}
        initial={{ y: 48, opacity: 0.92 }}
        animate={{ y: 0, opacity: 1 }}
        transition={SPRING_SHEET}
        className="w-full max-w-md max-h-[88dvh] overflow-y-auto"
        style={{
          background: PAPER,
          color: INK,
          border: `2.5px solid ${INK}`,
          borderRadius: "24px 24px 0 0",
          padding: "12px 18px calc(env(safe-area-inset-bottom,0px) + 22px)",
          boxShadow: "0 -14px 42px rgba(0,0,0,0.35)",
        }}
      >
        <div style={{ width: 42, height: 4.5, borderRadius: 99, background: "rgba(23,20,16,0.2)", margin: "0 auto 10px" }} />

        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 22, lineHeight: 1.05, color: INK }}>
              Report a bug
            </div>
            <div style={{ fontFamily: HAND, fontSize: 15.5, color: TOMATO, marginTop: 2 }}>
              spot something weird? attach a screenshot &amp; we&apos;ll fix it
            </div>
          </div>
          <motion.button
            type="button"
            whileTap={PRESS}
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full"
            style={{ background: CREAM_WARM, border: `1.5px solid ${INK}`, fontSize: 14, color: INK }}
          >
            ✕
          </motion.button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
          {/* Category pills */}
          <div>
            <div style={{ fontFamily: MONO, fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", color: INK_SOFT }}>
              WHAT KIND OF ISSUE?
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {CATEGORIES.map((c) => {
                const active = category === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    className="flex items-center gap-1.5 px-3 py-2 text-left active:scale-95 transition-transform"
                    style={{
                      background: active ? LIME : "#fff",
                      border: `2px solid ${INK}`,
                      borderRadius: 12,
                      boxShadow: active ? `2px 2px 0 ${INK}` : "none",
                      fontFamily: DISP,
                      fontWeight: 700,
                      fontSize: 13,
                      color: INK,
                    }}
                  >
                    <span aria-hidden>{c.emoji}</span>
                    <span className="truncate">{c.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional screen / area */}
          <div>
            <label
              htmlFor="bug-page"
              style={{ fontFamily: MONO, fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", color: INK_SOFT }}
            >
              WHERE IN MARCO? (OPTIONAL)
            </label>
            <input
              id="bug-page"
              type="text"
              value={pageArea}
              onChange={(e) => setPageArea(e.target.value)}
              placeholder="e.g. Home, Dinner Duel, Groceries, Recipe import…"
              maxLength={80}
              className="mt-1.5 w-full"
              style={{
                background: "#fff",
                border: `2px solid ${INK}`,
                borderRadius: 12,
                padding: "9px 12px",
                fontFamily: SANS,
                fontSize: 14,
                color: INK,
                outline: "none",
              }}
            />
          </div>

          {/* Description */}
          <div>
            <label
              htmlFor="bug-desc"
              style={{ fontFamily: MONO, fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", color: INK_SOFT }}
            >
              DESCRIPTION *
            </label>
            <textarea
              id="bug-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What happened? What were you trying to do?"
              maxLength={2500}
              required
              className="mt-1.5 w-full resize-none"
              style={{
                background: "#fff",
                border: `2px solid ${INK}`,
                borderRadius: 13,
                padding: "10px 12px",
                fontFamily: SANS,
                fontSize: 14,
                color: INK,
                lineHeight: 1.4,
                outline: "none",
              }}
            />
          </div>

          {/* Screenshot upload */}
          <div>
            <div className="flex items-center justify-between">
              <span style={{ fontFamily: MONO, fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", color: INK_SOFT }}>
                SCREENSHOTS ({attachments.length}/4)
              </span>
              {attachments.length < 4 && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    fontFamily: DISP,
                    fontWeight: 700,
                    fontSize: 12.5,
                    color: TOMATO,
                    background: "none",
                    border: "none",
                    padding: 0,
                  }}
                >
                  + Add screenshot
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              multiple
              onChange={handleFilesSelected}
              className="hidden"
            />

            {attachments.length === 0 ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-1.5 flex w-full items-center justify-center gap-2 py-4 active:scale-[0.99] transition-transform"
                style={{
                  background: CREAM_WARM,
                  border: `2px dashed ${INK}`,
                  borderRadius: 14,
                  fontFamily: DISP,
                  fontWeight: 700,
                  fontSize: 14,
                  color: INK,
                }}
              >
                <span aria-hidden>📸</span>
                <span>Attach screenshots (up to 4)</span>
              </button>
            ) : (
              <div className="mt-2 grid grid-cols-4 gap-2">
                {attachments.map((att, idx) => (
                  <div
                    key={att.previewUrl}
                    className="relative overflow-hidden"
                    style={{
                      aspectRatio: "1 / 1",
                      borderRadius: 11,
                      border: `2px solid ${INK}`,
                      background: CREAM_WARM,
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={att.previewUrl} alt={`Screenshot ${idx + 1}`} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeAttachment(idx)}
                      aria-label={`Remove screenshot ${idx + 1}`}
                      className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full"
                      style={{ background: INK, color: PAPER, fontSize: 11, border: "none" }}
                    >
                      ✕
                    </button>
                  </div>
                ))}
                {attachments.length < 4 && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Add another screenshot"
                    className="flex items-center justify-center"
                    style={{
                      aspectRatio: "1 / 1",
                      borderRadius: 11,
                      border: `2px dashed ${INK}`,
                      background: CREAM_WARM,
                      fontSize: 22,
                      color: INK,
                    }}
                  >
                    +
                  </button>
                )}
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl px-3 py-2 text-xs font-medium"
              style={{ background: "#FFF0ED", border: `1.5px solid ${TOMATO}`, color: INK }}
            >
              {error}
            </div>
          )}

          <motion.button
            type="submit"
            disabled={submitting || description.trim().length < 4}
            whileTap={PRESS}
            transition={SPRING_STICKER}
            className="w-full"
            style={{
              minHeight: 48,
              background: TOMATO,
              color: PAPER,
              fontFamily: DISP,
              fontWeight: 700,
              fontSize: 16,
              border: `2.5px solid ${INK}`,
              borderRadius: 14,
              boxShadow: `3px 4px 0 ${INK}`,
              opacity: submitting || description.trim().length < 4 ? 0.6 : 1,
            }}
          >
            {submitting ? "Uploading & saving…" : "Submit bug report"}
          </motion.button>
        </form>

        {/* User's past saved reports */}
        {pastReports.length > 0 && (
          <div className="mt-4 pt-3" style={{ borderTop: "1.5px dashed rgba(23,20,16,0.2)" }}>
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="flex w-full items-center justify-between text-left"
              style={{ background: "none", border: "none", padding: 0 }}
            >
              <span style={{ fontFamily: MONO, fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", color: INK_SOFT }}>
                YOUR SUBMITTED REPORTS ({pastReports.length})
              </span>
              <span style={{ fontFamily: SANS, fontSize: 12, fontWeight: 600, color: INK_SOFT }}>
                {showHistory ? "Hide ⌃" : "Show ⌄"}
              </span>
            </button>

            {showHistory && (
              <div className="mt-2.5 space-y-2">
                {pastReports.slice(0, 6).map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl p-2.5"
                    style={{ background: CREAM_WARM, border: `1.5px solid ${INK}` }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        style={{
                          background: BUTTER,
                          color: INK,
                          fontFamily: MONO,
                          fontSize: 9.5,
                          fontWeight: 700,
                          padding: "1px 6px",
                          borderRadius: 99,
                          border: `1px solid ${INK}`,
                        }}
                      >
                        {r.category.toUpperCase()}
                      </span>
                      <span style={{ fontFamily: MONO, fontSize: 9.5, color: INK_SOFT }}>
                        {new Date(r.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-snug" style={{ color: INK }}>
                      {r.description}
                    </p>
                    {r.screenshots.length > 0 && (
                      <div className="mt-2 flex gap-1.5">
                        {r.screenshots.map((url, idx) => (
                          <a
                            key={url}
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="block h-11 w-11 overflow-hidden rounded-lg"
                            style={{ border: `1.5px solid ${INK}` }}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={url} alt={`Bug screenshot ${idx + 1}`} className="h-full w-full object-cover" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </motion.div>
    </motion.div>
  );

  if (typeof document === "undefined") return null;
  return createPortal(modal, document.body);
}
