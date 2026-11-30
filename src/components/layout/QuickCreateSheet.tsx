"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { mutate as swrMutate } from "swr";
import { useRecipes } from "@/lib/hooks/use-data";
import { useToast } from "@/components/ui/Toast";
import { PRESS, SPRING_SHEET, SPRING_STICKER } from "@/lib/motion";
import { BUTTER, CREAM_WARM, DISPLAY, HAND, INK, INK_SOFT, LIME, MONO, PAPER, TOMATO } from "@/lib/theme";

const DISP = DISPLAY;
const SANS = "system-ui, -apple-system, sans-serif";

export default function QuickCreateSheet({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { showToast } = useToast();
  const { data: recipes = [] } = useRecipes();

  const [urlValue, setUrlValue] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState("");
  const [showCookPicker, setShowCookPicker] = useState(false);
  const [loggingId, setLoggingId] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function handleUrlExtract(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = urlValue.trim();
    if (!cleaned || extracting) return;
    setExtracting(true);
    setError("");
    try {
      const res = await fetch("/api/recipes/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: cleaned }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not extract that recipe link.");
      try {
        sessionStorage.setItem("importedRecipe", JSON.stringify(data.recipe));
      } catch {
        // ignore
      }
      onClose();
      router.push("/recipes/new?mode=extracted");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not extract link.");
      setExtracting(false);
    }
  }

  async function handleQuickCookLog(recipeId: string, title: string) {
    if (loggingId) return;
    setLoggingId(recipeId);
    try {
      const res = await fetch("/api/cooking-log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipe_id: recipeId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not log cook");
      // Refresh Home & Taste Receipt caches immediately
      void swrMutate((k: unknown) => typeof k === "string" && (k.startsWith("/api/kitchen") || k === "/api/cooking-goal"));
      onClose();
      showToast(
        data.alreadyConfirmed
          ? `🍳 Already logged ${title} today!`
          : `🎉 Cooked ${title} — saved ~$24 vs takeout!`,
        { variant: "success", duration: 3800 }
      );
    } catch {
      setError("Could not log cook right now.");
    } finally {
      setLoggingId(null);
    }
  }

  function go(href: string) {
    onClose();
    router.push(href);
  }

  const sheet = (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Quick actions"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16 }}
      onClick={onClose}
      className="fixed inset-0 z-[95] flex items-end justify-center"
      style={{ background: "rgba(23,20,16,0.62)", backdropFilter: "blur(5px)" }}
    >
      <motion.div
        onClick={(e) => e.stopPropagation()}
        initial={{ y: 60, opacity: 0.9 }}
        animate={{ y: 0, opacity: 1 }}
        transition={SPRING_SHEET}
        className="w-full max-w-lg max-h-[88dvh] overflow-y-auto"
        style={{
          background: "#EDE7DA",
          borderTopLeftRadius: 26,
          borderTopRightRadius: 26,
          border: `2.5px solid ${INK}`,
          borderBottom: "none",
          padding: "10px 16px calc(env(safe-area-inset-bottom,0px) + 22px)",
          boxShadow: "0 -18px 46px rgba(0,0,0,0.38)",
        }}
      >
        <div style={{ width: 42, height: 4.5, borderRadius: 99, background: "rgba(23,20,16,0.22)", margin: "0 auto 8px" }} />

        <div className="flex items-center justify-between">
          <div>
            <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 21, color: INK, lineHeight: 1.05 }}>
              Do something delicious
            </div>
            <div style={{ fontFamily: HAND, fontSize: 15, color: TOMATO, marginTop: 1 }}>
              save, duel, or log in seconds
            </div>
          </div>
          <motion.button
            type="button"
            whileTap={PRESS}
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full"
            style={{ background: PAPER, border: `1.5px solid ${INK}`, fontSize: 15, color: INK }}
          >
            ✕
          </motion.button>
        </div>

        {/* ── 1. HERO: Inline Save a Recipe URL ────────────────────────── */}
        <form
          onSubmit={(e) => void handleUrlExtract(e)}
          className="mt-3.5"
          style={{
            background: PAPER,
            border: `2.5px solid ${INK}`,
            borderRadius: 18,
            padding: "12px",
            boxShadow: `3px 4px 0 ${INK}`,
          }}
        >
          <div className="flex items-center justify-between">
            <span style={{ fontFamily: MONO, fontSize: 9.5, fontWeight: 700, letterSpacing: "0.12em", color: TOMATO }}>
              🔖 SAVE FROM ANYWHERE
            </span>
            <button
              type="button"
              onClick={() => go("/recipes?import=1")}
              style={{ fontFamily: SANS, fontSize: 11.5, fontWeight: 600, color: INK_SOFT, background: "none", border: "none", padding: 0 }}
            >
              Photo / PDF →
            </button>
          </div>
          <div className="mt-2 flex gap-2">
            <input
              type="url"
              value={urlValue}
              onChange={(e) => setUrlValue(e.target.value)}
              placeholder="Paste TikTok, Instagram, or recipe URL…"
              className="min-w-0 flex-1"
              style={{
                background: "#fff",
                border: `2px solid ${INK}`,
                borderRadius: 12,
                padding: "10px 11px",
                fontFamily: SANS,
                fontSize: 14,
                color: INK,
                outline: "none",
              }}
            />
            <motion.button
              type="submit"
              disabled={extracting || !urlValue.trim()}
              whileTap={PRESS}
              transition={SPRING_STICKER}
              style={{
                background: TOMATO,
                color: PAPER,
                fontFamily: DISP,
                fontWeight: 700,
                fontSize: 14.5,
                padding: "0 15px",
                borderRadius: 12,
                border: `2px solid ${INK}`,
                opacity: !urlValue.trim() && !extracting ? 0.55 : 1,
                whiteSpace: "nowrap",
              }}
            >
              {extracting ? "Saving…" : "Save"}
            </motion.button>
          </div>
          {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
        </form>

        {/* ── 2. HERO: 15-Second Dinner Duel ───────────────────────────── */}
        <motion.button
          type="button"
          whileTap={PRESS}
          transition={SPRING_STICKER}
          onClick={() => go("/duel")}
          className="mt-3 flex w-full items-center gap-3 text-left"
          style={{
            background: LIME,
            border: `2.5px solid ${INK}`,
            borderRadius: 18,
            padding: "13px 14px",
            boxShadow: `3px 4px 0 ${INK}`,
          }}
        >
          <span
            className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl"
            style={{ background: PAPER, border: `2px solid ${INK}`, fontSize: 22 }}
            aria-hidden
          >
            ⚡
          </span>
          <div className="min-w-0 flex-1">
            <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 17.5, color: INK, lineHeight: 1.05 }}>
              Start a 15-Sec Dinner Duel
            </div>
            <div style={{ fontFamily: SANS, fontSize: 12, color: INK_SOFT, marginTop: 2 }}>
              Swipe 5 dishes &amp; drop a match link in your chat — no signup needed
            </div>
          </div>
          <span style={{ fontFamily: DISP, fontWeight: 700, fontSize: 18, color: INK }}>→</span>
        </motion.button>

        {/* ── 3. Zero-Photo 1-Tap "I Cooked It" ────────────────────────── */}
        <div
          className="mt-3"
          style={{
            background: PAPER,
            border: `2px solid ${INK}`,
            borderRadius: 16,
            padding: "11px 13px",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                if (recipes.length > 0) setShowCookPicker((v) => !v);
                else go("/i-cooked");
              }}
              className="flex flex-1 items-center gap-2.5 text-left"
              style={{ background: "none", border: "none", padding: 0 }}
            >
              <span
                className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl"
                style={{ background: BUTTER, border: `1.5px solid ${INK}`, fontSize: 19 }}
                aria-hidden
              >
                🍳
              </span>
              <div className="min-w-0 flex-1">
                <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 16, color: INK, lineHeight: 1.08 }}>
                  Log a cook (no photo needed)
                </div>
                <div style={{ fontFamily: SANS, fontSize: 12, color: INK_SOFT, marginTop: 1 }}>
                  1 tap logs it &amp; banks ~$24 saved vs takeout
                </div>
              </div>
              <span style={{ fontFamily: DISP, fontWeight: 700, fontSize: 15, color: INK_SOFT }}>
                {showCookPicker ? "⌃" : "⌄"}
              </span>
            </button>
          </div>

          {showCookPicker && recipes.length > 0 && (
            <div className="mt-2.5 space-y-1.5 pt-2" style={{ borderTop: "1.5px dashed rgba(23,20,16,0.16)" }}>
              {recipes.slice(0, 4).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  disabled={loggingId === r.id}
                  onClick={() => void handleQuickCookLog(r.id, r.title)}
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left active:scale-[0.98] transition-transform"
                  style={{ background: CREAM_WARM, border: `1.5px solid ${INK}` }}
                >
                  <span className="truncate" style={{ fontFamily: DISP, fontWeight: 700, fontSize: 14, color: INK }}>
                    {r.title}
                  </span>
                  <span
                    className="flex-shrink-0"
                    style={{
                      background: LIME,
                      color: INK,
                      fontFamily: MONO,
                      fontSize: 10,
                      fontWeight: 700,
                      padding: "2px 8px",
                      borderRadius: 99,
                      border: `1.5px solid ${INK}`,
                    }}
                  >
                    {loggingId === r.id ? "Logging…" : "Cooked ✓"}
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => go("/i-cooked")}
                className="w-full pt-1 text-center"
                style={{ fontFamily: SANS, fontSize: 12, fontWeight: 600, color: TOMATO, background: "none", border: "none" }}
              >
                Want to post a photo instead? →
              </button>
            </div>
          )}
        </div>

        {/* ── 4. Compact Secondary Strip: Text Marco + Potluck ─────────── */}
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => go("/profile/text")}
            className="flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
            style={{
              minHeight: 42,
              background: PAPER,
              border: `2px solid ${INK}`,
              borderRadius: 13,
              fontFamily: DISP,
              fontWeight: 700,
              fontSize: 13.5,
              color: INK,
            }}
          >
            <span aria-hidden>💬</span>
            <span>Text Marco</span>
          </button>
          <button
            type="button"
            onClick={() => go("/potluck")}
            className="flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
            style={{
              minHeight: 42,
              background: PAPER,
              border: `2px solid ${INK}`,
              borderRadius: 13,
              fontFamily: DISP,
              fontWeight: 700,
              fontSize: 13.5,
              color: INK,
            }}
          >
            <span aria-hidden>🍲</span>
            <span>Start a Potluck</span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );

  if (typeof document === "undefined") return null;
  return createPortal(sheet, document.body);
}
