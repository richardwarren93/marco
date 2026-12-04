"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import MarcoPhone, { type MarcoScreen } from "@/components/onboarding/MarcoPhone";
import TomatoMascot from "@/components/gamification/TomatoMascot";
import {
  BOTTLENECK_OPTIONS,
  DEFAULT_DRAFT,
  HOUSEHOLD_META,
  TAKEOUT_OPTIONS,
  estimateSavings,
  formatMoney,
  loadDraft,
  saveDraft,
  type BottleneckId,
  type HouseholdChoice,
  type OnboardingDraft,
  type TakeoutChoice,
} from "@/lib/onboarding-draft";
import { SPRING_STICKER } from "@/lib/motion";
import {
  BUTTER,
  DISPLAY,
  HAND,
  INK,
  INK_SOFT,
  LIME,
  MONO,
  PAPER,
  SURFACE,
  TOMATO,
} from "@/lib/theme";

const DISP = DISPLAY;
const SANS = "system-ui, -apple-system, sans-serif";
const DOTS = "radial-gradient(rgba(23,20,16,0.055) 1px, transparent 1px)";

const TOTAL_STEPS = 5;

const LOOP_TABS: {
  id: "save" | "plan" | "grocery" | "friends";
  label: string;
  screen: MarcoScreen;
  eyebrow: string;
  caption: string;
}[] = [
  {
    id: "save",
    label: "Text",
    screen: "save",
    eyebrow: "TEXT RECIPES · SAVE FROM SOCIALS",
    caption: "Text Marco any TikTok, Reel, or link — clean recipe card in seconds.",
  },
  {
    id: "plan",
    label: "Plan",
    screen: "plan",
    eyebrow: "MEAL PLAN IN 60 SECONDS",
    caption: "Pick 3–4 dinners for the week so 6pm panic never turns into takeout.",
  },
  {
    id: "grocery",
    label: "Household",
    screen: "grocery",
    eyebrow: "SHARED WITH YOUR HOUSEHOLD",
    caption: "Auto-built grocery list in sync with your partner, family, or roommates.",
  },
  {
    id: "friends",
    label: "Friends",
    screen: "feed",
    eyebrow: "SHARE WITH CLOSE FRIENDS",
    caption: "Cook from what your friends actually make at a shared Table & Potluck.",
  },
];

const primaryBtn: React.CSSProperties = {
  color: PAPER,
  background: TOMATO,
  fontFamily: DISP,
  fontWeight: 700,
  fontSize: 17,
  padding: "15px 0",
  borderRadius: 16,
  border: `2.5px solid ${INK}`,
  boxShadow: `4px 5px 0 ${INK}`,
};

export default function OnboardingTour({
  onDone,
}: {
  onDone: (draft: OnboardingDraft) => void;
}) {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<OnboardingDraft>(() => loadDraft() ?? DEFAULT_DRAFT);
  const [loopIdx, setLoopIdx] = useState(0);
  const [loopManual, setLoopManual] = useState(false);
  const [buildingPhase, setBuildingPhase] = useState(0); // 0..3 for quick blueprint build

  const est = useMemo(() => estimateSavings(draft), [draft]);
  const bottleneck = useMemo(
    () => BOTTLENECK_OPTIONS.find((b) => b.id === draft.bottleneck) ?? BOTTLENECK_OPTIONS[1],
    [draft.bottleneck]
  );

  // Auto-cycle the 3-step loop preview until the user taps a tab themselves.
  useEffect(() => {
    if (step !== 3 || loopManual) return;
    const id = setInterval(() => setLoopIdx((v) => (v + 1) % LOOP_TABS.length), 3200);
    return () => clearInterval(id);
  }, [step, loopManual]);

  // Tactile 1.1s "building your kitchen plan..." beat when entering Step 4 (Blueprint).
  useEffect(() => {
    if (step !== 4) return;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      const t = setTimeout(() => setBuildingPhase(3), 0);
      return () => clearTimeout(t);
    }
    const t0 = setTimeout(() => setBuildingPhase(0), 0);
    const t1 = setTimeout(() => setBuildingPhase(1), 320);
    const t2 = setTimeout(() => setBuildingPhase(2), 680);
    const t3 = setTimeout(() => setBuildingPhase(3), 1080);
    return () => {
      clearTimeout(t0);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [step]);

  function updateDraft(patch: Partial<OnboardingDraft>) {
    setDraft((prev) => {
      const next = { ...prev, ...patch };
      saveDraft(next);
      return next;
    });
  }

  function finish() {
    saveDraft(draft);
    onDone(draft);
  }

  return (
    <div
      className="min-h-[100dvh] w-full"
      style={{ background: SURFACE, backgroundImage: DOTS, backgroundSize: "13px 13px", color: INK }}
    >
      <div
        className="relative mx-auto flex w-full max-w-md flex-col px-5"
        style={{
          minHeight: "100dvh",
          paddingTop: "calc(env(safe-area-inset-top,0px) + 14px)",
          paddingBottom: "calc(env(safe-area-inset-bottom,0px) + 20px)",
        }}
      >
        {/* ── Top chrome: back · segmented progress bar · skip ────────────── */}
        <div className="flex items-center gap-3">
          {step > 0 ? (
            <button
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              aria-label="Back"
              className="flex items-center justify-center active:scale-95 transition-transform"
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                background: PAPER,
                border: `2px solid ${INK}`,
                fontFamily: DISP,
                fontWeight: 700,
                fontSize: 16,
                color: INK,
                flexShrink: 0,
              }}
            >
              ←
            </button>
          ) : (
            <span style={{ fontFamily: DISP, fontWeight: 700, fontSize: 19, color: INK, flexShrink: 0 }}>
              Marco<span style={{ color: TOMATO }}>.</span>
            </span>
          )}

          <div className="flex flex-1 items-center gap-1.5" role="progressbar" aria-valuenow={step + 1} aria-valuemin={1} aria-valuemax={TOTAL_STEPS}>
            {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
              <span
                key={i}
                style={{
                  flex: 1,
                  height: 7,
                  borderRadius: 99,
                  background: i <= step ? TOMATO : "rgba(23,20,16,0.14)",
                  border: i <= step ? `1.5px solid ${INK}` : "1.5px solid transparent",
                  transition: "all 0.25s ease",
                }}
              />
            ))}
          </div>

          <button
            onClick={finish}
            style={{
              fontFamily: HAND,
              fontSize: 15,
              color: INK,
              opacity: 0.58,
              background: "none",
              border: "none",
              flexShrink: 0,
            }}
          >
            skip →
          </button>
        </div>

        {/* ── Step content ────────────────────────────────────────────────── */}
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.2 }}
            className="flex flex-1 flex-col justify-between sm:justify-center sm:pb-8"
            style={{ paddingTop: 18 }}
          >
            {step === 0 && (
              <TakeoutStep
                draft={draft}
                yearlyTakeout={est.currentTakeoutYearly}
                onTakeout={(takeout: TakeoutChoice) => updateDraft({ takeout })}
                onHousehold={(household: HouseholdChoice) => updateDraft({ household })}
                onNext={() => setStep(1)}
              />
            )}

            {step === 1 && (
              <BottleneckStep
                selected={draft.bottleneck}
                activeOption={bottleneck}
                onSelect={(id: BottleneckId) => updateDraft({ bottleneck: id })}
                onNext={() => setStep(2)}
              />
            )}

            {step === 2 && (
              <GoalSavingsStep
                draft={draft}
                est={est}
                onTarget={(weeklyTarget: number) => updateDraft({ weeklyTarget })}
                onNext={() => setStep(3)}
              />
            )}

            {step === 3 && (
              <CoreLoopStep
                activeIdx={loopIdx}
                onPick={(idx: number) => {
                  setLoopManual(true);
                  setLoopIdx(idx);
                }}
                onNext={() => setStep(4)}
              />
            )}

            {step === 4 && (
              <BlueprintStep
                draft={draft}
                est={est}
                bottleneck={bottleneck}
                buildingPhase={buildingPhase}
                onClaim={finish}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ── Step 0: Takeout Reality Check ("The Bleed") ──────────────────────────── */
function TakeoutStep({
  draft,
  yearlyTakeout,
  onTakeout,
  onHousehold,
  onNext,
}: {
  draft: OnboardingDraft;
  yearlyTakeout: number;
  onTakeout: (v: TakeoutChoice) => void;
  onHousehold: (v: HouseholdChoice) => void;
  onNext: () => void;
}) {
  const monthlyTakeout = Math.round(yearlyTakeout / 12);
  const hurts = draft.takeout !== "rare";

  return (
    <>
      <div>
        <Eyebrow text="STEP 1 · BE HONEST" />
        <h1 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 30, lineHeight: 1.04, color: INK, marginTop: 6 }}>
          How often do you grab takeout?
        </h1>

        {/* Household selector pills */}
        <div className="flex items-center gap-2" style={{ marginTop: 14 }}>
          <span style={{ fontFamily: HAND, fontSize: 14, color: INK_SOFT, flexShrink: 0 }}>feeding:</span>
          {(["solo", "couple", "family"] as HouseholdChoice[]).map((key) => {
            const on = draft.household === key;
            const meta = HOUSEHOLD_META[key];
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                onClick={() => onHousehold(key)}
                className="flex-1 active:scale-95 transition-transform"
                style={{
                  fontFamily: DISP,
                  fontWeight: 700,
                  fontSize: 12.5,
                  color: INK,
                  background: on ? BUTTER : PAPER,
                  border: `2px solid ${INK}`,
                  borderRadius: 99,
                  padding: "7px 8px",
                  whiteSpace: "nowrap",
                  boxShadow: on ? `2px 2px 0 ${INK}` : "none",
                }}
              >
                {meta.label}
              </button>
            );
          })}
        </div>

        {/* Takeout frequency options */}
        <div className="space-y-2.5" style={{ marginTop: 14 }}>
          {TAKEOUT_OPTIONS.map((opt) => {
            const on = draft.takeout === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={on}
                onClick={() => onTakeout(opt.id)}
                className="w-full flex items-center gap-3 text-left active:scale-[0.99] transition-transform"
                style={{
                  background: on ? LIME : PAPER,
                  border: `2.5px solid ${INK}`,
                  borderRadius: 15,
                  padding: "12px 14px",
                  boxShadow: on ? `3px 4px 0 ${INK}` : `2px 2px 0 rgba(23,20,16,0.18)`,
                  transform: on ? "translate(-1px,-1px)" : "none",
                }}
              >
                <span style={{ fontSize: 22, flexShrink: 0 }} aria-hidden>{opt.emoji}</span>
                <div className="min-w-0 flex-1">
                  <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 16, color: INK, lineHeight: 1.1 }}>{opt.label}</div>
                  <div style={{ fontFamily: SANS, fontSize: 12.5, color: INK_SOFT, marginTop: 2 }}>{opt.sub}</div>
                </div>
                <span
                  aria-hidden
                  className="flex items-center justify-center flex-shrink-0"
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 99,
                    border: `2px solid ${INK}`,
                    background: on ? INK : "#fff",
                    color: LIME,
                    fontSize: 13,
                    fontWeight: 700,
                  }}
                >
                  {on ? "✓" : ""}
                </span>
              </button>
            );
          })}
        </div>

        {/* Live Thermal Takeout Receipt */}
        <div
          className="relative"
          style={{
            marginTop: 16,
            background: "#FFFDF8",
            border: `2px solid ${INK}`,
            borderRadius: 12,
            padding: "11px 14px",
            transform: "rotate(-0.8deg)",
            boxShadow: `3px 4px 0 ${INK}`,
          }}
        >
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.1em", color: INK_SOFT }}>
                EST. TAKEOUT RECEIPT
              </div>
              <div style={{ fontFamily: HAND, fontSize: 14, color: INK_SOFT, marginTop: 1 }}>
                {hurts ? `~${formatMoney(monthlyTakeout)}/mo to delivery & takeout` : "already cooking — let's make it effortless"}
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 24, color: TOMATO, lineHeight: 1 }}>
                {formatMoney(yearlyTakeout)}
              </div>
              <div style={{ fontFamily: MONO, fontSize: 9.5, color: INK_SOFT }}>/ YEAR</div>
            </div>
          </div>
        </div>
      </div>

      <button
        onClick={onNext}
        className="mt-5 w-full active:scale-[0.98] transition-transform"
        style={primaryBtn}
      >
        {hurts ? "Ouch — let's fix that →" : "Let's upgrade dinner →"}
      </button>
    </>
  );
}

/* ── Step 1: The 6pm Bottleneck ("Mirroring") ─────────────────────────────── */
function BottleneckStep({
  selected,
  activeOption,
  onSelect,
  onNext,
}: {
  selected: BottleneckId;
  activeOption: (typeof BOTTLENECK_OPTIONS)[number];
  onSelect: (id: BottleneckId) => void;
  onNext: () => void;
}) {
  return (
    <>
      <div>
        <Eyebrow text="STEP 2 · THE 6PM TRAP" />
        <h1 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 30, lineHeight: 1.04, color: INK, marginTop: 6 }}>
          What kills dinner most nights?
        </h1>
        <p style={{ fontFamily: SANS, fontSize: 14, color: INK_SOFT, marginTop: 6 }}>
          We&apos;ll tune Marco around your biggest friction point.
        </p>

        <div className="space-y-2.5" style={{ marginTop: 16 }}>
          {BOTTLENECK_OPTIONS.map((opt) => {
            const on = selected === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={on}
                onClick={() => onSelect(opt.id)}
                className="w-full flex items-start gap-3 text-left active:scale-[0.99] transition-transform"
                style={{
                  background: on ? BUTTER : PAPER,
                  border: `2.5px solid ${INK}`,
                  borderRadius: 15,
                  padding: "12px 14px",
                  boxShadow: on ? `3px 4px 0 ${INK}` : `2px 2px 0 rgba(23,20,16,0.18)`,
                  transform: on ? "translate(-1px,-1px)" : "none",
                }}
              >
                <span style={{ fontSize: 22, lineHeight: 1.1, flexShrink: 0 }} aria-hidden>{opt.emoji}</span>
                <div className="min-w-0 flex-1">
                  <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 15.5, color: INK, lineHeight: 1.12 }}>
                    {opt.title}
                  </div>
                  <div style={{ fontFamily: SANS, fontSize: 12.5, color: INK_SOFT, marginTop: 3, lineHeight: 1.3 }}>
                    {opt.sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Tailored Marco micro-response */}
        <div
          className="flex items-center gap-2.5"
          style={{
            marginTop: 16,
            background: PAPER,
            border: `2px solid ${INK}`,
            borderRadius: 14,
            padding: "10px 12px",
          }}
        >
          <span
            aria-hidden
            className="flex flex-shrink-0 items-center justify-center overflow-hidden"
            style={{ width: 34, height: 34, borderRadius: 99, background: LIME, border: `2px solid ${INK}` }}
          >
            <TomatoMascot state="thriving" size={27} greeting />
          </span>
          <p style={{ fontFamily: SANS, fontSize: 13, color: INK, lineHeight: 1.35 }}>
            {activeOption.marcoFix}
          </p>
        </div>
      </div>

      <button onClick={onNext} className="mt-5 w-full active:scale-[0.98] transition-transform" style={primaryBtn}>
        Set my weekly goal →
      </button>
    </>
  );
}

/* ── Step 2: Weekly Cooking Goal & Live Savings Calculator ────────────────── */
function GoalSavingsStep({
  draft,
  est,
  onTarget,
  onNext,
}: {
  draft: OnboardingDraft;
  est: ReturnType<typeof estimateSavings>;
  onTarget: (n: number) => void;
  onNext: () => void;
}) {
  const DAYS = [2, 3, 4, 5, 6, 7];

  return (
    <>
      <div>
        <Eyebrow text="STEP 3 · YOUR SAVINGS GOAL" />
        <h1 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 30, lineHeight: 1.04, color: INK, marginTop: 6 }}>
          How many nights a week do you want to cook?
        </h1>

        {/* Tactile day picker */}
        <div className="grid grid-cols-6 gap-2" style={{ marginTop: 18 }}>
          {DAYS.map((n) => {
            const on = draft.weeklyTarget === n;
            return (
              <button
                key={n}
                type="button"
                aria-pressed={on}
                onClick={() => onTarget(n)}
                className="relative flex flex-col items-center justify-center active:scale-95 transition-transform"
                style={{
                  height: 58,
                  borderRadius: 14,
                  background: on ? LIME : PAPER,
                  border: `2.5px solid ${INK}`,
                  boxShadow: on ? `3px 4px 0 ${INK}` : `1px 2px 0 rgba(23,20,16,0.18)`,
                  transform: on ? "translate(-1px,-2px) rotate(-2deg)" : "none",
                }}
              >
                <span style={{ fontFamily: DISP, fontWeight: 700, fontSize: 22, color: INK, lineHeight: 1 }}>
                  {n}
                </span>
                <span style={{ fontFamily: MONO, fontSize: 8.5, color: INK_SOFT, marginTop: 2 }}>
                  /wk
                </span>
                {n === 4 && (
                  <span
                    style={{
                      position: "absolute",
                      top: -10,
                      background: TOMATO,
                      color: PAPER,
                      fontFamily: MONO,
                      fontSize: 7.5,
                      fontWeight: 700,
                      padding: "2px 5px",
                      borderRadius: 99,
                      border: `1.5px solid ${INK}`,
                      whiteSpace: "nowrap",
                    }}
                  >
                    SWEET SPOT
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Hero Taped Savings Card */}
        <div
          className="relative"
          style={{
            marginTop: 24,
            background: PAPER,
            border: `2.5px solid ${INK}`,
            borderRadius: 20,
            padding: "20px 18px 18px",
            boxShadow: `5px 6px 0 ${INK}`,
            transform: "rotate(-0.6deg)",
          }}
        >
          <span
            aria-hidden
            style={{
              position: "absolute",
              top: -11,
              left: "50%",
              marginLeft: -42,
              width: 84,
              height: 20,
              background: BUTTER,
              opacity: 0.88,
              transform: "rotate(-3deg)",
              border: "1px solid rgba(23,20,16,0.14)",
            }}
          />

          <div style={{ fontFamily: MONO, fontSize: 10.5, letterSpacing: "0.1em", color: INK_SOFT, textAlign: "center" }}>
            ESTIMATED SAVINGS · {HOUSEHOLD_META[draft.household].label.toUpperCase()}
          </div>

          <motion.div
            key={est.yearlySaved}
            initial={{ scale: 0.92, opacity: 0.6 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={SPRING_STICKER}
            className="text-center"
            style={{ marginTop: 6 }}
          >
            <span style={{ position: "relative", display: "inline-block" }}>
              <span
                aria-hidden
                style={{
                  position: "absolute",
                  left: "-4%",
                  right: "-4%",
                  bottom: "8%",
                  height: "42%",
                  background: LIME,
                  transform: "rotate(-1.2deg)",
                  borderRadius: 4,
                }}
              />
              <span style={{ position: "relative", fontFamily: DISP, fontWeight: 700, fontSize: 44, color: INK, lineHeight: 1 }}>
                +{formatMoney(est.yearlySaved)}
              </span>
            </span>
            <span style={{ fontFamily: DISP, fontWeight: 700, fontSize: 18, color: INK_SOFT, marginLeft: 5 }}>
              /yr
            </span>
          </motion.div>

          <div className="text-center" style={{ fontFamily: HAND, fontSize: 16, color: TOMATO, marginTop: 6 }}>
            ~{formatMoney(est.monthlySaved)}/month — {est.tangibleReward}
          </div>

          {/* Visual meal-cost comparison bars */}
          <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1.5px dashed rgba(23,20,16,0.16)" }}>
            <div className="space-y-2.5">
              <div>
                <div className="flex items-center justify-between" style={{ fontFamily: SANS, fontSize: 12, fontWeight: 600, color: INK }}>
                  <span>🍳 Cooking with Marco</span>
                  <span style={{ fontFamily: MONO }}>~$5.50 / person</span>
                </div>
                <div style={{ height: 10, borderRadius: 99, background: "rgba(23,20,16,0.08)", marginTop: 4, overflow: "hidden", border: `1.5px solid ${INK}` }}>
                  <div style={{ width: "26%", height: "100%", background: LIME }} />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between" style={{ fontFamily: SANS, fontSize: 12, fontWeight: 600, color: INK_SOFT }}>
                  <span>🛵 Avg. takeout + fees</span>
                  <span style={{ fontFamily: MONO }}>~$23.00 / person</span>
                </div>
                <div style={{ height: 10, borderRadius: 99, background: "rgba(23,20,16,0.08)", marginTop: 4, overflow: "hidden", border: `1.5px solid ${INK}` }}>
                  <div style={{ width: "100%", height: "100%", background: TOMATO }} />
                </div>
              </div>
            </div>
            <div style={{ fontFamily: SANS, fontSize: 11.5, color: INK_SOFT, marginTop: 10, textAlign: "center" }}>
              Every night you cook saves about <b style={{ color: INK }}>{formatMoney(est.perCookSaved)}</b>.
            </div>
          </div>
        </div>
      </div>

      <button onClick={onNext} className="mt-5 w-full active:scale-[0.98] transition-transform" style={primaryBtn}>
        Lock in {draft.weeklyTarget} nights/wk →
      </button>
    </>
  );
}

/* ── Step 3: Interactive 4-Pillar Product Showcase ────────────────────────── */
function CoreLoopStep({
  activeIdx,
  onPick,
  onNext,
}: {
  activeIdx: number;
  onPick: (idx: number) => void;
  onNext: () => void;
}) {
  const cur = LOOP_TABS[activeIdx];

  return (
    <>
      <div className="flex flex-1 flex-col">
        <Eyebrow text="STEP 4 · EVERYTHING IN ONE KITCHEN" />
        <h1 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 27, lineHeight: 1.04, color: INK, marginTop: 5 }}>
          Text it. Plan it. Share it.
        </h1>

        {/* Interactive 4-pillar selector */}
        <div
          className="grid grid-cols-4 gap-1"
          style={{
            marginTop: 12,
            background: PAPER,
            border: `2.5px solid ${INK}`,
            borderRadius: 14,
            padding: 4,
            boxShadow: `3px 3px 0 ${INK}`,
          }}
        >
          {LOOP_TABS.map((t, i) => {
            const on = i === activeIdx;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={on}
                onClick={() => onPick(i)}
                className="relative active:scale-95 transition-transform"
                style={{
                  fontFamily: DISP,
                  fontWeight: 700,
                  fontSize: 12,
                  color: INK,
                  background: on ? LIME : "transparent",
                  border: on ? `2px solid ${INK}` : "2px solid transparent",
                  borderRadius: 10,
                  padding: "7px 2px",
                  whiteSpace: "nowrap",
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Live phone mockup */}
        <div className="flex flex-1 flex-col items-center justify-center" style={{ paddingTop: 12, paddingBottom: 6, minHeight: 0 }}>
          <div style={{ height: "min(356px, 43vh)", width: "calc(min(356px, 43vh) * 186 / 380)" }}>
            <MarcoPhone screen={cur.screen} />
          </div>
          <div style={{ fontFamily: MONO, fontSize: 9.5, fontWeight: 700, letterSpacing: "0.1em", color: TOMATO, marginTop: 12 }}>
            {cur.eyebrow}
          </div>
          <p className="text-center" style={{ fontFamily: SANS, fontSize: 13.5, color: INK, fontWeight: 500, marginTop: 4, maxWidth: "20rem", lineHeight: 1.38 }}>
            {cur.caption}
          </p>
        </div>
      </div>

      <button onClick={onNext} className="mt-4 w-full active:scale-[0.98] transition-transform" style={primaryBtn}>
        Build my kitchen plan →
      </button>
    </>
  );
}

/* ── Step 4: Personalized Blueprint Reveal ("The Endowment Payoff") ────────── */
function BlueprintStep({
  draft,
  est,
  bottleneck,
  buildingPhase,
  onClaim,
}: {
  draft: OnboardingDraft;
  est: ReturnType<typeof estimateSavings>;
  bottleneck: (typeof BOTTLENECK_OPTIONS)[number];
  buildingPhase: number;
  onClaim: () => void;
}) {
  const ready = buildingPhase >= 3;

  if (!ready) {
    const lines = [
      `Crunching your takeout spend (${formatMoney(est.currentTakeoutYearly)}/yr)`,
      `Setting your ${draft.weeklyTarget}-night weekly cooking goal`,
      "Wiring your auto-built grocery list",
    ];
    return (
      <div className="flex flex-1 flex-col items-center justify-center text-center px-2">
        <div
          className="flex items-center justify-center"
          style={{
            width: 96,
            height: 96,
            borderRadius: 28,
            background: LIME,
            border: `3px solid ${INK}`,
            boxShadow: `5px 6px 0 ${INK}`,
            transform: "rotate(-4deg)",
          }}
        >
          <TomatoMascot state="thriving" size={76} greeting />
        </div>
        <h1 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 28, color: INK, marginTop: 22 }}>
          Building your kitchen plan…
        </h1>
        <div className="w-full space-y-2.5 text-left" style={{ marginTop: 22, maxWidth: 320 }}>
          {lines.map((line, i) => {
            const done = buildingPhase > i;
            return (
              <div
                key={line}
                className="flex items-center gap-2.5"
                style={{
                  background: PAPER,
                  border: `2px solid ${INK}`,
                  borderRadius: 12,
                  padding: "10px 12px",
                  opacity: done ? 1 : 0.45,
                  transition: "opacity 0.25s ease",
                }}
              >
                <span
                  className="flex items-center justify-center flex-shrink-0"
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 99,
                    background: done ? LIME : "transparent",
                    border: `2px solid ${INK}`,
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  {done ? "✓" : ""}
                </span>
                <span style={{ fontFamily: SANS, fontSize: 13.5, fontWeight: 600, color: INK }}>{line}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <>
      <div>
        <div className="text-center">
          <span
            style={{
              display: "inline-block",
              background: TOMATO,
              color: PAPER,
              fontFamily: MONO,
              fontWeight: 700,
              fontSize: 10,
              letterSpacing: "0.12em",
              padding: "4px 10px",
              borderRadius: 99,
              border: `2px solid ${INK}`,
              transform: "rotate(-2deg)",
            }}
          >
            YOUR KITCHEN BLUEPRINT IS READY
          </span>

          <h1 style={{ fontFamily: DISP, fontWeight: 700, fontSize: 34, lineHeight: 1.02, color: INK, marginTop: 12 }}>
            Save{" "}
            <span style={{ position: "relative", display: "inline-block" }}>
              <span
                aria-hidden
                style={{
                  position: "absolute",
                  left: "-3%",
                  right: "-3%",
                  bottom: "6%",
                  height: "42%",
                  background: LIME,
                  transform: "rotate(-1deg)",
                  borderRadius: 4,
                }}
              />
              <span style={{ position: "relative" }}>{formatMoney(est.yearlySaved)}</span>
            </span>{" "}
            this year
          </h1>
          <p style={{ fontFamily: HAND, fontSize: 16, color: TOMATO, marginTop: 6 }}>
            by cooking {draft.weeklyTarget} nights a week instead of ordering out
          </p>
        </div>

        {/* Taped Personal Blueprint Card */}
        <div
          className="relative"
          style={{
            marginTop: 20,
            background: PAPER,
            border: `2.5px solid ${INK}`,
            borderRadius: 20,
            padding: "18px 16px 16px",
            boxShadow: `5px 6px 0 ${INK}`,
          }}
        >
          <span
            aria-hidden
            style={{
              position: "absolute",
              top: -11,
              left: "50%",
              marginLeft: -42,
              width: 84,
              height: 20,
              background: BUTTER,
              opacity: 0.88,
              transform: "rotate(-3deg)",
              border: "1px solid rgba(23,20,16,0.14)",
            }}
          />

          <div className="grid grid-cols-2 gap-2.5">
            <div style={{ background: "#fff", border: `2px solid ${INK}`, borderRadius: 12, padding: "10px 12px" }}>
              <div style={{ fontFamily: MONO, fontSize: 9.5, color: INK_SOFT }}>WEEKLY GOAL</div>
              <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 21, color: INK, marginTop: 2 }}>
                {draft.weeklyTarget} nights
              </div>
              <div style={{ fontFamily: SANS, fontSize: 11.5, color: INK_SOFT }}>
                ~{formatMoney(est.perCookSaved)} saved/cook
              </div>
            </div>
            <div style={{ background: LIME, border: `2px solid ${INK}`, borderRadius: 12, padding: "10px 12px" }}>
              <div style={{ fontFamily: MONO, fontSize: 9.5, color: INK }}>MONTHLY BACK</div>
              <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 21, color: INK, marginTop: 2 }}>
                +{formatMoney(est.monthlySaved)}
              </div>
              <div style={{ fontFamily: SANS, fontSize: 11.5, color: INK }}>
                {HOUSEHOLD_META[draft.household].label}
              </div>
            </div>
          </div>

          <div className="space-y-2.5" style={{ marginTop: 14, paddingTop: 14, borderTop: "1.5px dashed rgba(23,20,16,0.16)" }}>
            {[
              { label: "Your #1 fix:", val: bottleneck.blueprintLine },
              { label: "Save anywhere:", val: "Text Marco or paste TikTok, IG & web links" },
              {
                label: draft.household === "solo" ? "Cook together:" : "Household sync:",
                val:
                  draft.household === "solo"
                    ? "Auto groceries + share cooks with close friends"
                    : "One shared plan & grocery list + friends' Table",
              },
            ].map((row) => (
              <div key={row.label} className="flex items-start gap-2">
                <span
                  aria-hidden
                  className="flex items-center justify-center flex-shrink-0"
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 99,
                    background: TOMATO,
                    color: PAPER,
                    fontSize: 11,
                    fontWeight: 700,
                    marginTop: 1,
                    border: `1.5px solid ${INK}`,
                  }}
                >
                  ✓
                </span>
                <div style={{ fontFamily: SANS, fontSize: 13.5, color: INK, lineHeight: 1.3 }}>
                  <b>{row.label}</b> {row.val}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Trust / social proof bar */}
        <div
          className="text-center"
          style={{
            marginTop: 14,
            fontFamily: SANS,
            fontSize: 12.5,
            color: INK_SOFT,
          }}
        >
          <span style={{ color: "#D97706", letterSpacing: "1px" }}>★★★★★</span>{" "}
          Home cooks with a weekly plan cook <b style={{ color: INK }}>2.4× more</b> &amp; waste less food
        </div>
      </div>

      <button onClick={onClaim} className="mt-5 w-full active:scale-[0.98] transition-transform" style={primaryBtn}>
        Claim my {formatMoney(est.yearlySaved)}/yr plan →
      </button>
    </>
  );
}

function Eyebrow({ text }: { text: string }) {
  return (
    <div style={{ fontFamily: MONO, fontSize: 10.5, fontWeight: 600, letterSpacing: "0.1em", color: TOMATO }}>
      {text}
    </div>
  );
}
