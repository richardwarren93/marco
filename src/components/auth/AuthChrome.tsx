"use client";

// Shared "beautiful-chaos" chrome for every opening screen (landing, sign-up,
// sign-in, password reset) so Marco's zany tone is unmistakable from the very
// first tap. Everything here is SVG + CSS: ink borders, hard offset shadows,
// washi tape, tilted food polaroids, scribbles, sticker badges and the winking
// tomato. Pages compose <AuthShell> + these primitives.

import Image from "next/image";
import TomatoMascot from "@/components/gamification/TomatoMascot";

// The palette and the faces live in src/lib/theme.ts. These re-exports keep
// the pages that import colour and chrome from one place working unchanged.
import { INK, PAPER, TOMATO, LIME, BUTTER, PINK, SURFACE, DISPLAY as DISP, HAND } from "@/lib/theme";
export { INK, PAPER, TOMATO, LIME, BUTTER, COBALT, PINK, LAV, DISPLAY as DISP, HAND } from "@/lib/theme";
export const SANS = "system-ui, -apple-system, sans-serif";

export const dotted: React.CSSProperties = { background: SURFACE, backgroundImage: "radial-gradient(rgba(23,20,16,0.05) 1px, transparent 1px)", backgroundSize: "13px 13px" };

// Hard offset "sticker" shadow — the signature chaos depth cue.
export const hardShadow = (c = INK, x = 5, y = 6) => `${x}px ${y}px 0 ${c}`;

export const inkBtn: React.CSSProperties = { background: INK, color: PAPER, fontFamily: DISP, fontWeight: 700, fontSize: 16, padding: "15px 0", borderRadius: 16, border: `2.5px solid ${INK}`, boxShadow: "4px 5px 0 rgba(23,20,16,0.25)" };
export const tomatoBtn: React.CSSProperties = { background: TOMATO, color: PAPER, fontFamily: DISP, fontWeight: 700, fontSize: 18, padding: "17px 0", borderRadius: 18, border: `2.5px solid ${INK}`, boxShadow: `5px 6px 0 ${INK}` };
export const paperBtn: React.CSSProperties = { background: PAPER, color: INK, fontFamily: DISP, fontWeight: 700, fontSize: 15, padding: "14px 0", borderRadius: 16, border: `2.5px solid ${INK}`, boxShadow: "3px 4px 0 rgba(23,20,16,0.22)" };
export const inputStyle: React.CSSProperties = { marginTop: 7, background: "#fff", border: `2.5px solid ${INK}`, borderRadius: 13, padding: "13px 15px", fontFamily: SANS, fontSize: 16, color: INK, boxShadow: "3px 3px 0 rgba(23,20,16,0.12)", outline: "none" };

/* ── Little primitives ─────────────────────────────────────────────────────── */

export function Wordmark({ size = 24 }: { size?: number }) {
  return (
    <span style={{ fontFamily: DISP, fontWeight: 700, fontSize: size, color: INK, letterSpacing: "-0.02em" }}>
      Marco<span style={{ color: TOMATO }}>.</span>
    </span>
  );
}

export function Squiggle({ w = 150, color = TOMATO }: { w?: number; color?: string }) {
  return (
    <svg width={w} height={w * 0.073} viewBox="0 0 150 11" fill="none" aria-hidden className="block" style={{ marginTop: 3 }}>
      <path d="M2 7 C 26 2, 50 10, 76 6 S 128 2, 148 6" stroke={color} strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}

// A strip of washi tape — translucent, taped-on feel.
export function Tape({ color = BUTTER, w = 120, rot = -8, style }: { color?: string; w?: number; rot?: number; style?: React.CSSProperties }) {
  return (
    <div aria-hidden style={{ position: "absolute", width: w, height: 26, background: color, opacity: 0.8, transform: `rotate(${rot}deg)`, boxShadow: "inset 0 0 0 1px rgba(23,20,16,0.08)", ...style }} />
  );
}

// A little hand-labelled food polaroid.
//
// These are decoration, 80–120 CSS px wide, and they used to be raw <img>
// tags pointing straight at the source JPEG — so the landing page downloaded
// 155 KB of mapo tofu to paint a 92 px square. next/image serves them at the
// size they actually render, as AVIF where the browser takes it.
export function Polaroid({ src, caption, rot = -5, w = 118, captionColor = INK, style }: { src: string; caption?: string; rot?: number; w?: number; captionColor?: string; style?: React.CSSProperties }) {
  const inner = Math.round((w - 12) * 2); // padding off, then 2x for retina
  return (
    <div aria-hidden style={{ position: "absolute", width: w, background: PAPER, border: `2.5px solid ${INK}`, borderRadius: 8, padding: 6, paddingBottom: caption ? 2 : 6, transform: `rotate(${rot}deg)`, boxShadow: `4px 6px 0 ${INK}`, ...style }}>
      {/* eager: these sit at the page edges and several are partly off-canvas,
          so next/image's default lazy loading never fired for them and the
          frames stayed empty. They are a few KB each — just load them. */}
      <Image src={src} alt="" width={inner} height={inner} sizes={`${w}px`} loading="eager" style={{ width: "100%", height: "auto", aspectRatio: "1/1", objectFit: "cover", borderRadius: 4, border: `1.5px solid ${INK}`, display: "block" }} />
      {caption && <div style={{ fontFamily: HAND, fontSize: 14, color: captionColor, textAlign: "center", marginTop: 3, lineHeight: 1.1 }}>{caption}</div>}
    </div>
  );
}

// A rotated sticker/badge with ink border + hard shadow.
export function Sticker({ children, bg = LIME, rot = -4, color = INK, font = HAND, size = 14, style }: { children: React.ReactNode; bg?: string; rot?: number; color?: string; font?: string; size?: number; style?: React.CSSProperties }) {
  return (
    <div aria-hidden style={{ position: "absolute", background: bg, color, fontFamily: font, fontWeight: 700, fontSize: size, padding: "6px 13px", borderRadius: 99, border: `2.5px solid ${INK}`, transform: `rotate(${rot}deg)`, boxShadow: `3px 4px 0 ${INK}`, whiteSpace: "nowrap", ...style }}>
      {children}
    </div>
  );
}

export function Sparkle({ size = 20, color = BUTTER, style }: { size?: number; color?: string; style?: React.CSSProperties }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill={color} stroke={INK} strokeWidth={1.4} style={{ position: "absolute", ...style }}>
      <path d="M12 1 Q13.5 9 23 12 Q13.5 15 12 23 Q10.5 15 1 12 Q10.5 9 12 1 Z" />
    </svg>
  );
}

export function Heart({ size = 18, color = PINK, style }: { size?: number; color?: string; style?: React.CSSProperties }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill={color} stroke={INK} strokeWidth={1.4} style={{ position: "absolute", ...style }}>
      <path d="M12 21s-7.5-4.9-10-9.2C.3 8.6 1.6 5 5 5c2 0 3.2 1.2 4 2.3C9.8 6.2 11 5 13 5c3.4 0 4.7 3.6 3 6.8C18.5 16.1 12 21 12 21z" />
    </svg>
  );
}

// Highlighter swash behind a word (wrap the word, pass as children).
export function Highlight({ children, color = LIME }: { children: React.ReactNode; color?: string }) {
  return (
    <span style={{ position: "relative", display: "inline-block" }}>
      <span aria-hidden style={{ position: "absolute", left: "-3%", right: "-3%", bottom: "6%", height: "42%", background: color, transform: "rotate(-1.2deg)", zIndex: 0, borderRadius: 3 }} />
      <span style={{ position: "relative", zIndex: 1 }}>{children}</span>
    </span>
  );
}

/* ── The shared shell: dotted bg + edge decorations + centred content ───────── */

export function AuthShell({ children, density = "frame" }: { children: React.ReactNode; density?: "frame" | "full" }) {
  return (
    <div className="relative min-h-[100dvh] w-full overflow-hidden flex flex-col" style={{ ...dotted, color: INK }}>
      {/* Decorative scatter — tucked cleanly into the far corners so the centre
          column (headings, inputs, CTAs, sign-in links) stays 100% clear even
          on 375–390 px phones. */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {/* top corners */}
        <Tape color={BUTTER} w={132} rot={-12} style={{ top: 18, left: -54 }} />
        {density === "full" ? (
          <Polaroid src="/onboarding/recipes/mapo-tofu.jpg" caption="saved ✨" rot={9} w={84} style={{ top: 14, right: -28 }} />
        ) : (
          <Tape color={LIME} w={118} rot={11} style={{ top: 20, right: -46 }} />
        )}
        <Sparkle size={16} color={BUTTER} style={{ top: 112, left: 16 }} />
        {density === "full" && <Heart size={14} color={PINK} style={{ top: 102, right: 86 }} />}

        {/* bottom corners — subtle edge accents that never collide with footer links */}
        {density === "full" && (
          <>
            <Sparkle size={15} color={LIME} style={{ bottom: 132, left: 18 }} />
            <Heart size={16} color={TOMATO} style={{ bottom: 144, right: 20 }} />
          </>
        )}
        <Tape color={PINK} w={110} rot={-9} style={{ bottom: -8, left: -42, opacity: 0.55 }} />
        <Tape color={BUTTER} w={110} rot={8} style={{ bottom: -8, right: -42, opacity: 0.65 }} />
      </div>

      <div className="relative z-10 flex flex-1 flex-col">{children}</div>
    </div>
  );
}

// The winking tomato in a tilted card — the brand's face, for hero moments.
export function MascotCard({ size = 128, bg = LIME, rot = -4 }: { size?: number; bg?: string; rot?: number }) {
  return (
    <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: size, height: size, background: bg, border: `3px solid ${INK}`, borderRadius: 32, transform: `rotate(${rot}deg)`, boxShadow: `6px 8px 0 ${INK}` }}>
      <TomatoMascot state="thriving" size={Math.round(size * 0.82)} greeting />
    </div>
  );
}
