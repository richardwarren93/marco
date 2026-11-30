// Shared model & client persistence for Marco's pre-auth onboarding funnel.
// Captures takeout reality, household size, 6pm bottleneck, and weekly cooking
// goal BEFORE auth so the personalized savings blueprint carries across signup
// into /onboarding and persists to cooking_goals + user_preferences.

export type HouseholdChoice = "solo" | "couple" | "family";
export type TakeoutChoice = "rare" | "some" | "often" | "always";
export type BottleneckId = "scattered" | "no_plan" | "groceries" | "waste";

export interface OnboardingDraft {
  takeout: TakeoutChoice;
  household: HouseholdChoice;
  bottleneck: BottleneckId;
  weeklyTarget: number; // 1..7 nights/week
}

export const DEFAULT_DRAFT: OnboardingDraft = {
  takeout: "often",
  household: "couple",
  bottleneck: "no_plan",
  weeklyTarget: 4,
};

const DRAFT_KEY = "marco_onboarding_draft_v2";
const SAVINGS_KEY = "marco_onboarding_savings_v2";

// Transparent, conservative US benchmarks per person per meal:
// average delivery/takeout meal ~$23 (with fees/tip) vs ~$5.50 home-cooked.
const TAKEOUT_PER_PERSON = 23;
const HOME_PER_PERSON = 5.5;
const DELTA_PER_PERSON = TAKEOUT_PER_PERSON - HOME_PER_PERSON; // $17.50 saved per meal per person

export const HOUSEHOLD_META: Record<
  HouseholdChoice,
  { label: string; sub: string; size: number; type: string; emoji: string }
> = {
  solo: { label: "Just me", sub: "1 person", size: 1, type: "solo", emoji: "🧑‍🍳" },
  couple: { label: "2 of us", sub: "partner / roommate", size: 2, type: "partner", emoji: "🍳" },
  family: { label: "3+ family", sub: "3–4 mouths", size: 3, type: "family", emoji: "🍝" },
};

export const TAKEOUT_OPTIONS: {
  id: TakeoutChoice;
  label: string;
  sub: string;
  nightsPerWeek: number;
  emoji: string;
}[] = [
  { id: "some", label: "1–2 nights", sub: "mostly chaotic weeknights", nightsPerWeek: 1.5, emoji: "🥡" },
  { id: "often", label: "3–4 nights", sub: "the classic 6pm panic", nightsPerWeek: 3.5, emoji: "🛵" },
  { id: "always", label: "5+ nights", sub: "delivery apps know my code", nightsPerWeek: 5.5, emoji: "🔥" },
  { id: "rare", label: "Almost never", sub: "I just want better, easier dinners", nightsPerWeek: 0.75, emoji: "🥗" },
];

export const BOTTLENECK_OPTIONS: {
  id: BottleneckId;
  title: string;
  sub: string;
  emoji: string;
  marcoFix: string;
  blueprintLine: string;
}[] = [
  {
    id: "scattered",
    title: "Saved everywhere, never cooked",
    sub: "TikTok, Instagram, screenshots — lost by dinner",
    emoji: "📱",
    marcoFix: "Text or paste any link and Marco strips out the fluff into a clean recipe card.",
    blueprintLine: "One kitchen for every link & photo",
  },
  {
    id: "no_plan",
    title: "The 6pm \"what's for dinner?\" stare",
    sub: "Hungry + tired = ordering takeout again",
    emoji: "🗓️",
    marcoFix: "Pick 3–4 nights in 60 seconds so dinner is decided before you're starving.",
    blueprintLine: "Your week decided before 6pm hits",
  },
  {
    id: "groceries",
    title: "Missing half the ingredients",
    sub: "Hate building grocery lists from 4 different tabs",
    emoji: "🛒",
    marcoFix: "Your grocery list writes itself from your meal plan, merged & sorted by aisle.",
    blueprintLine: "Auto-built, aisle-sorted grocery list",
  },
  {
    id: "waste",
    title: "Buying groceries that go bad",
    sub: "Spending money twice — at the store and on takeout",
    emoji: "💸",
    marcoFix: "Buy only what's on this week's plan so nothing rots in the crisper drawer.",
    blueprintLine: "Shop exact quantities, zero wasted food",
  },
];

export interface SavingsEstimate {
  householdSize: number;
  takeoutNightsPerWeek: number;
  currentTakeoutYearly: number;
  savedNightsPerWeek: number;
  perCookSaved: number;
  monthlySaved: number;
  yearlySaved: number;
  tangibleReward: string;
}

export function estimateSavings(draft: OnboardingDraft): SavingsEstimate {
  const hh = HOUSEHOLD_META[draft.household];
  const tk = TAKEOUT_OPTIONS.find((t) => t.id === draft.takeout) ?? TAKEOUT_OPTIONS[1];
  // Scale slightly sub-linearly for households of 3+ (shared sides/bulk cooking)
  const scale = hh.size === 1 ? 1 : hh.size === 2 ? 1.75 : 2.35;

  const currentTakeoutYearly = Math.round(tk.nightsPerWeek * TAKEOUT_PER_PERSON * scale * 52);
  // Every planned home-cooked night replaces a takeout/convenience spend, capped reasonably
  // so numbers stay realistic & trustworthy (never cartoonish).
  const replaceableNights = Math.min(draft.weeklyTarget, Math.max(1.5, tk.nightsPerWeek));
  const perCookSaved = Math.round(DELTA_PER_PERSON * scale);
  const yearlySaved = Math.round(replaceableNights * DELTA_PER_PERSON * scale * 52);
  const monthlySaved = Math.round(yearlySaved / 12);

  const tangibleReward =
    yearlySaved >= 4500
      ? "a dream vacation every year"
      : yearlySaved >= 2800
        ? "a real vacation + zero guilt"
        : yearlySaved >= 1600
          ? "two weekend getaways a year"
          : "a nice bonus back in your pocket";

  return {
    householdSize: hh.size,
    takeoutNightsPerWeek: tk.nightsPerWeek,
    currentTakeoutYearly,
    savedNightsPerWeek: replaceableNights,
    perCookSaved,
    monthlySaved,
    yearlySaved,
    tangibleReward,
  };
}

export function formatMoney(n: number): string {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

export function saveDraft(draft: OnboardingDraft) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    const est = estimateSavings(draft);
    sessionStorage.setItem(
      SAVINGS_KEY,
      JSON.stringify({
        weeklyTarget: draft.weeklyTarget,
        yearlySaved: est.yearlySaved,
        perCookSaved: est.perCookSaved,
      })
    );
  } catch {
    /* ignore storage errors */
  }
}

export function loadDraft(): OnboardingDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OnboardingDraft>;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      takeout: parsed.takeout ?? DEFAULT_DRAFT.takeout,
      household: parsed.household ?? DEFAULT_DRAFT.household,
      bottleneck: parsed.bottleneck ?? DEFAULT_DRAFT.bottleneck,
      weeklyTarget:
        typeof parsed.weeklyTarget === "number" && parsed.weeklyTarget >= 1 && parsed.weeklyTarget <= 7
          ? Math.round(parsed.weeklyTarget)
          : DEFAULT_DRAFT.weeklyTarget,
    };
  } catch {
    return null;
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

export function loadSessionSavings(): {
  weeklyTarget: number;
  yearlySaved: number;
  perCookSaved: number;
} | null {
  try {
    const raw = sessionStorage.getItem(SAVINGS_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
