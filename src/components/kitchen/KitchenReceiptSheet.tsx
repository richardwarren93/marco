"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import useSWR from "swr";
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

  async function handleShare() {
    if (!data) return;
    const url = typeof window !== "undefined" ? `${window.location.origin}/duel` : "https://marco-eta-lyart.vercel.app";
    const text = `🧾 ${data.name}'s Marco Kitchen Receipt\n${data.persona.emoji} ${data.persona.title}\n"${data.aiRead}"\n🔥 ${data.stats.cooksThisWeek}/${data.stats.weeklyTarget} cooks this week · ~$${data.stats.projectedAnnual.toLocaleString()}/yr pace vs DoorDash\nSpirit Chef: ${data.spiritChef}\nThink our tastes match? Duel me → ${url}`;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: `${data.name}'s Kitchen Receipt`, text });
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

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Your Taste Receipt"
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      style={{ background: "rgba(23,20,16,0.72)", backdropFilter: "blur(4px)" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm max-h-[86dvh] overflow-y-auto"
        style={{ paddingBottom: 12 }}
      >
        {/* Thermal receipt paper */}
        <div
          style={{
            background: "#FFFDF7",
            color: INK,
            border: `2.5px solid ${INK}`,
            borderRadius: "18px 18px 8px 8px",
            boxShadow: `6px 8px 0 ${INK}`,
            padding: "18px 18px 20px",
            position: "relative",
          }}
        >
          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full active:scale-90 transition-transform"
            style={{ background: "#F3ECE0", border: `1.5px solid ${INK}`, fontSize: 15, color: INK }}
          >
            ✕
          </button>

          {/* Receipt Header */}
          <div className="text-center">
            <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.2em", color: INK_SOFT, fontWeight: 700 }}>
              *** MARCO KITCHEN RECEIPT ***
            </div>
            <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 22, marginTop: 4 }}>
              {data ? `${data.name}'s Taste Aura` : "Printing receipt..."}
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
                  borderRadius: 14,
                  padding: "13px 12px",
                  border: `2px solid ${INK}`,
                }}
              >
                <div style={{ fontSize: 26, lineHeight: 1 }}>{data.persona.emoji}</div>
                <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 19, color: LIME, marginTop: 5, lineHeight: 1.12 }}>
                  {data.persona.title}
                </div>
                <p style={{ fontFamily: SANS, fontSize: 12.5, color: "rgba(251,247,238,0.84)", marginTop: 6, lineHeight: 1.4 }}>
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
                  <div style={{ fontFamily: MONO, fontSize: 10, color: INK_SOFT, letterSpacing: "0.1em", marginBottom: 4 }}>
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
                <span style={{ fontSize: 11, color: INK_SOFT }}>ANNUAL PACE VS DOORDASH</span>
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 700,
                    background: LIME,
                    padding: "1px 6px",
                    borderRadius: 6,
                    border: `1.5px solid ${INK}`,
                  }}
                >
                  ~${data.stats.projectedAnnual.toLocaleString()}/YR
                </span>
              </div>

              {/* Faux barcode */}
              <div className="mt-4 flex flex-col items-center">
                <div
                  aria-hidden
                  className="flex h-7 w-48 items-stretch justify-between overflow-hidden opacity-85"
                >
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
                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className="flex-1 active:scale-95 transition-transform"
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
                </button>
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
      </div>
    </div>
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
