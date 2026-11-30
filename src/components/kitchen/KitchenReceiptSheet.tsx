"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { motion } from "motion/react";
import useSWR from "swr";
import { PRESS, SPRING_SHEET, SPRING_STICKER } from "@/lib/motion";
import { BUTTER, DISPLAY, HAND, INK, INK_SOFT, LIME, MONO, PAPER, TOMATO } from "@/lib/theme";

const DISP = DISPLAY;
const SANS = "system-ui, -apple-system, sans-serif";

interface ReceiptData {
  name: string;
  friendCode: string | null;
  persona: { title: string; aura: string; emoji: string };
  aiRead: string;
  spiritChef: string;
  topCuisine: string;
  topFlavors: { axis: string; pct: number }[];
  signatureDishes: string[];
  stats: {
    recipesSaved: number;
    cooksThisWeek: number;
    weeklyTarget: number;
    totalCooks: number;
    perCookSaved: number;
    savedThisWeek: number;
    projectedAnnual: number;
  };
  generatedAt: string;
}

export default function KitchenReceiptSheet({ onClose }: { onClose: () => void }) {
  const { data, isLoading } = useSWR<ReceiptData>("/api/kitchen-receipt", {
    revalidateOnFocus: false,
    dedupingInterval: 60000,
  });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function handleShare() {
    if (!data) return;
    const url = typeof window !== "undefined" ? `${window.location.origin}/duel` : "https://marco-eta-lyart.vercel.app";
    const text = `🧾 ${data.name}'s Marco Taste Receipt\n${data.persona.emoji} ${data.persona.title}\n"${data.aiRead}"\n🔥 ${data.stats.cooksThisWeek}/${data.stats.weeklyTarget} cooks this week · ~$${data.stats.projectedAnnual.toLocaleString()}/yr pace vs DoorDash\nSpirit Chef: ${data.spiritChef}\nThink our tastes match? Duel me → ${url}`;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: `${data.name}'s Taste Receipt`, text });
        return;
      } catch {
        // Fall through
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      // ignore
    }
  }

  const displayName = data?.name
    ? data.name.length > 18
      ? `${data.name.slice(0, 16)}…`
      : data.name
    : "";

  const modal = (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Your Taste Receipt"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18 }}
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      style={{ background: "rgba(23,20,16,0.72)", backdropFilter: "blur(6px)" }}
    >
      <motion.div
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, y: 28, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={SPRING_SHEET}
        className="w-full max-w-sm max-h-[86dvh] overflow-y-auto"
        style={{ scrollbarWidth: "none" }}
      >
        {/* Thermal receipt paper with serrated sawtooth bottom */}
        <div
          style={{
            background: "#FFFDF7",
            color: INK,
            border: `2.5px solid ${INK}`,
            borderBottom: "none",
            borderRadius: "20px 20px 0 0",
            boxShadow: `6px 8px 0 rgba(23,20,16,0.45)`,
            padding: "18px 18px 16px",
            position: "relative",
          }}
        >
          {/* Close button */}
          <motion.button
            type="button"
            whileTap={PRESS}
            onClick={onClose}
            aria-label="Close receipt"
            className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full"
            style={{ background: "#F3ECE0", border: `1.5px solid ${INK}`, fontSize: 14, color: INK }}
          >
            ✕
          </motion.button>

          {/* Receipt Header */}
          <div className="text-center pr-6 pl-6">
            <div style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.2em", color: INK_SOFT, fontWeight: 700 }}>
              *** MARCO TASTE RECEIPT ***
            </div>
            <div className="truncate" style={{ fontFamily: DISP, fontWeight: 700, fontSize: 21, marginTop: 4 }}>
              {data ? `${displayName}'s Aura` : "Printing receipt..."}
            </div>
            <div style={{ fontFamily: MONO, fontSize: 10, color: INK_SOFT, marginTop: 2 }}>
              {new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toUpperCase()}
              {data?.friendCode ? ` · #${data.friendCode}` : ""}
            </div>
          </div>

          <hr style={{ border: "none", borderTop: "1.5px dashed rgba(23,20,16,0.28)", margin: "12px 0" }} />

          {isLoading || !data ? (
            <div className="py-10 text-center">
              <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-[var(--ink)] border-t-transparent" />
              <div className="mt-3" style={{ fontFamily: HAND, fontSize: 16, color: TOMATO }}>
                reading your taste DNA...
              </div>
            </div>
          ) : (
            <>
              {/* Persona stamp */}
              <div
                className="text-center"
                style={{
                  background: "linear-gradient(155deg, #211B16 0%, #15120F 100%)",
                  color: PAPER,
                  borderRadius: 15,
                  padding: "13px 13px",
                  border: `2px solid ${INK}`,
                }}
              >
                <div style={{ fontSize: 26, lineHeight: 1 }}>{data.persona.emoji}</div>
                <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 19, color: LIME, marginTop: 5, lineHeight: 1.12 }}>
                  {data.persona.title}
                </div>
                <p style={{ fontFamily: SANS, fontSize: 12.5, color: "rgba(251,247,238,0.86)", marginTop: 6, lineHeight: 1.42 }}>
                  &ldquo;{data.aiRead}&rdquo;
                </p>
              </div>

              <hr style={{ border: "none", borderTop: "1.5px dashed rgba(23,20,16,0.28)", margin: "12px 0" }} />

              {/* Monospace receipt rows */}
              <div className="space-y-1.5" style={{ fontFamily: MONO, fontSize: 11.5 }}>
                <Row label="RECIPES SAVED" value={`${data.stats.recipesSaved} DISHES`} />
                <Row label="WEEKLY COOK GOAL" value={`${data.stats.cooksThisWeek}/${data.stats.weeklyTarget} COOKS`} />
                <Row label="SPIRIT CHEF" value={data.spiritChef.toUpperCase()} />
                <Row label="TOP CUISINE" value={data.topCuisine.toUpperCase()} />
                {data.topFlavors.map((f) => (
                  <Row key={f.axis} label={`FLAVOR: ${f.axis.toUpperCase()}`} value={`${f.pct}%`} />
                ))}
              </div>

              {data.signatureDishes.length > 0 && (
                <>
                  <hr style={{ border: "none", borderTop: "1.5px dashed rgba(23,20,16,0.28)", margin: "12px 0" }} />
                  <div style={{ fontFamily: MONO, fontSize: 9.5, color: INK_SOFT, letterSpacing: "0.1em", marginBottom: 4 }}>
                    RECENT ROTATION
                  </div>
                  <div className="space-y-1" style={{ fontFamily: MONO, fontSize: 11 }}>
                    {data.signatureDishes.map((d, i) => (
                      <Row key={i} label={`0${i + 1} ${d.toUpperCase().slice(0, 22)}`} value={`-$${data.stats.perCookSaved}`} />
                    ))}
                  </div>
                </>
              )}

              <hr style={{ border: "none", borderTop: "2px solid #171410", margin: "12px 0" }} />

              {/* Money saved subtotal */}
              <div className="flex items-baseline justify-between" style={{ fontFamily: MONO }}>
                <span style={{ fontSize: 12, fontWeight: 700 }}>SAVED / COOK</span>
                <span style={{ fontSize: 16, fontWeight: 700, color: TOMATO }}>
                  ~${data.stats.perCookSaved}
                </span>
              </div>
              <div className="mt-1 flex items-baseline justify-between" style={{ fontFamily: MONO }}>
                <span style={{ fontSize: 10.5, color: INK_SOFT }}>ANNUAL PACE VS DOORDASH</span>
                <span
                  style={{
                    fontSize: 13.5,
                    fontWeight: 700,
                    background: LIME,
                    padding: "2px 7px",
                    borderRadius: 6,
                    border: `1.5px solid ${INK}`,
                  }}
                >
                  ~${data.stats.projectedAnnual.toLocaleString()}/YR
                </span>
              </div>

              {/* Faux barcode */}
              <div className="mt-4 flex flex-col items-center">
                <div aria-hidden className="flex h-6 w-48 items-stretch justify-between overflow-hidden opacity-85">
                  {[2, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 3, 2, 1, 2, 1, 3, 1, 2, 2].map((w, i) => (
                    <span key={i} style={{ width: w * 2, background: INK }} />
                  ))}
                </div>
                <span style={{ fontFamily: MONO, fontSize: 9, letterSpacing: "0.22em", color: INK_SOFT, marginTop: 4 }}>
                  COOK MORE · SPEND LESS
                </span>
              </div>

              {/* Share + Duel CTAs */}
              <div className="mt-4 flex gap-2">
                <motion.button
                  type="button"
                  whileTap={PRESS}
                  transition={SPRING_STICKER}
                  onClick={() => void handleShare()}
                  className="flex-1"
                  style={{
                    minHeight: 44,
                    background: TOMATO,
                    color: PAPER,
                    fontFamily: DISP,
                    fontWeight: 700,
                    fontSize: 14.5,
                    border: `2px solid ${INK}`,
                    borderRadius: 13,
                    boxShadow: `2px 3px 0 ${INK}`,
                  }}
                >
                  {copied ? "✓ Copied!" : "Share receipt"}
                </motion.button>
                <Link
                  href="/duel"
                  onClick={onClose}
                  className="flex items-center justify-center active:scale-95 transition-transform"
                  style={{
                    minHeight: 44,
                    padding: "0 14px",
                    background: BUTTER,
                    color: INK,
                    fontFamily: DISP,
                    fontWeight: 700,
                    fontSize: 14,
                    border: `2px solid ${INK}`,
                    borderRadius: 13,
                    boxShadow: `2px 3px 0 ${INK}`,
                    textDecoration: "none",
                  }}
                >
                  ⚡ Duel →
                </Link>
              </div>
            </>
          )}
        </div>

        {/* Serrated thermal receipt sawtooth edge */}
        <svg
          viewBox="0 0 360 14"
          preserveAspectRatio="none"
          aria-hidden
          className="block w-full"
          style={{ height: 12, marginTop: -1 }}
        >
          <path
            d="M0 0 L360 0 L360 4 L348 13 L336 4 L324 13 L312 4 L300 13 L288 4 L276 13 L264 4 L252 13 L240 4 L228 13 L216 4 L204 13 L192 4 L180 13 L168 4 L156 13 L144 4 L132 13 L120 4 L108 13 L96 4 L84 13 L72 4 L60 13 L48 4 L36 13 L24 4 L12 13 L0 4 Z"
            fill="#FFFDF7"
            stroke={INK}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <rect x="2" y="0" width="356" height="3" fill="#FFFDF7" />
        </svg>
      </motion.div>
    </motion.div>
  );

  if (typeof document === "undefined") return null;
  return createPortal(modal, document.body);
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="truncate" style={{ color: INK_SOFT }}>{label}</span>
      <span className="flex-shrink-0 font-bold" style={{ color: INK }}>{value}</span>
    </div>
  );
}
