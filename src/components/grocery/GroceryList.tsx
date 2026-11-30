"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { apiFetcher } from "@/lib/hooks/use-data";
import type { GroceryItem as GroceryItemType, GroceryList as GroceryListType } from "@/types";
import GroceryItem from "./GroceryItem";
import SharedRecipeCard from "@/components/recipes/SharedRecipeCard";
import { BUTTER, CREAM_WARM, DISPLAY, HAND, INK, INK_MUTED, INK_SOFT, LIME, PAPER, SURFACE, TOMATO, TOMATO_DARK } from "@/lib/theme";

const AddItemSheet = dynamic(() => import("./AddItemSheet"), { ssr: false });
const EditItemSheet = dynamic(() => import("./EditItemSheet"), { ssr: false });
const OrderOnlineSheet = dynamic(() => import("./OrderOnlineSheet"), { ssr: false });

// In-memory cache of cost estimates keyed by sorted item signature so checking
// and unchecking items never triggers repeated Claude Haiku calls.
const costEstimateCache = new Map<string, { total_low: number; total_high: number; annual_cashback: number }>();

// ─── Category config ──────────────────────────────────────────────────────────
const CATEGORY_CONFIG: Record<string, { label: string; emoji: string }> = {
  produce: { label: "Produce",              emoji: "🥬" },
  protein: { label: "Protein",              emoji: "🥩" },
  dairy:   { label: "Dairy & Eggs",         emoji: "🥛" },
  pantry:  { label: "Pantry",               emoji: "🥫" },
  spice:   { label: "Spices & Condiments",  emoji: "🧂" },
  frozen:  { label: "Frozen",               emoji: "🧊" },
  bakery:  { label: "Bakery",               emoji: "🍞" },
  other:   { label: "Other",                emoji: "📦" },
};

const CATEGORY_SORT_ORDER = [
  "produce", "protein", "dairy", "pantry", "spice", "frozen", "bakery", "other",
];

// Map legacy DB category strings (for items generated before the canonicalization
// fix) into the canonical UI keys, so existing rows render in the right group
// until the next regenerate cleans them up.
const CATEGORY_ALIAS: Record<string, string> = {
  canned: "pantry",
  condiment: "spice",
  spices: "spice",
  grain: "bakery",
};

function canonicalUiCategory(cat: string | null): string {
  const c = (cat || "other").toLowerCase();
  return CATEGORY_ALIAS[c] ?? c;
}

function categoryLabel(cat: string | null): string {
  // Per Marco design: no emoji glyphs in section labels — labels are
  // pure mono-tracked uppercase text. The category emoji map is kept on
  // CATEGORY_CONFIG only for legacy callers (not used here anymore).
  const c = canonicalUiCategory(cat);
  const cfg = CATEGORY_CONFIG[c];
  return cfg ? cfg.label : c;
}

function categorySort(cat: string | null): number {
  const idx = CATEGORY_SORT_ORDER.indexOf(canonicalUiCategory(cat));
  return idx === -1 ? 999 : idx;
}

// ─── Date range helpers ───────────────────────────────────────────────────────
type RangePreset = "this_week" | "next_week" | "custom";

function localDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getMonday(date: Date): string {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
  return localDateStr(d);
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T12:00:00");
  d.setDate(d.getDate() + days);
  return localDateStr(d);
}

function getPresetRange(preset: RangePreset, customRange: { start: string; end: string }) {
  if (preset === "this_week") {
    const start = getMonday(new Date());
    return { start, end: addDays(start, 6) };
  }
  if (preset === "next_week") {
    const now = new Date();
    now.setDate(now.getDate() + 7);
    const start = getMonday(now);
    return { start, end: addDays(start, 6) };
  }
  return customRange;
}

function getDayLabel(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("en-US", { weekday: "short" });
}

// ─── Types ────────────────────────────────────────────────────────────────────
interface HouseholdGroceryItem extends GroceryItemType {
  owner_name?: string;
}

interface MealPlanSummaryItem {
  id: string;
  planned_date: string;
  meal_type: string;
  servings: number;
  is_household?: boolean;
  owner_name?: string | null;
  recipe: {
    id: string;
    title: string;
    image_url: string | null;
    prep_time_minutes: number | null;
    cook_time_minutes: number | null;
  };
}

type GroupMode = "category" | "meal";

// ─── Main component ───────────────────────────────────────────────────────────
export default function GroceryList() {
  const router = useRouter();

  // Range
  const [rangePreset, setRangePreset] = useState<RangePreset>("this_week");
  const [customRange, setCustomRange] = useState(() => {
    const start = getMonday(new Date());
    return { start, end: addDays(start, 6) };
  });
  const [rangePickerOpen, setRangePickerOpen] = useState(false);

  // Grouping — Meal is the default per brand UX (one cook = one shopping run).
  const [groupMode, setGroupMode] = useState<GroupMode>("meal");
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  // Meal plan summary
  const [mealsExpanded, setMealsExpanded] = useState(true);
  const [excludedMealIds, setExcludedMealIds] = useState<Set<string>>(new Set());

  // Data (SWR-cached)
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [autoGenerated, setAutoGenerated] = useState(false);

  // Cost estimate
  const [estimating, setEstimating] = useState(false);
  const [costEstimate, setCostEstimate] = useState<{
    items: { name: string; estimate_low: number; estimate_high: number }[];
    total_low: number;
    total_high: number;
    notes: string;
  } | null>(null);
  const [costSummary, setCostSummary] = useState<{
    total_low: number;
    total_high: number;
    annual_cashback: number;
  } | null>(null);
  const [costLoading, setCostLoading] = useState(false);

  // Sheets
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [editItem, setEditItem] = useState<GroceryItemType | null>(null);
  const [orderOnlineOpen, setOrderOnlineOpen] = useState(false);

  const dateRange = useMemo(
    () => getPresetRange(rangePreset, customRange),
    [rangePreset, customRange]
  );

  // ── SWR fetch ──────────────────────────────────────────────────────────────
  const swrKey = `/api/grocery-list?date_start=${dateRange.start}&date_end=${dateRange.end}`;
  const { data: groceryData, isLoading: loading, mutate: mutateGrocery } = useSWR(
    swrKey, apiFetcher, { revalidateOnFocus: false, dedupingInterval: 5000 }
  );

  const list: GroceryListType | null = groceryData?.list ?? null;
  const items: GroceryItemType[] = groceryData?.items ?? [];
  const householdItems: HouseholdGroceryItem[] = groceryData?.householdItems ?? [];
  const mealPlanChanged: boolean = groceryData?.meal_plan_changed ?? false;
  const meals: MealPlanSummaryItem[] = groceryData?.meals ?? [];

  // ── Auto-generate when there's no list yet ────────────────────────────────
  // Gate on meals.length > 0 so users who open Grocery before adding meals don't
  // flip the autoGenerated flag on a doomed POST (it 400s with no meals) and
  // then never retry once meals arrive.
  useEffect(() => {
    if (!loading && !list && meals.length > 0 && !generating && !autoGenerated) {
      setAutoGenerated(true);
      handleAutoGenerate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, list, meals.length]);

  // ── Auto-sync when meal plan has changed ──────────────────────────────────
  const lastSyncedAt = useRef<string | null>(null);
  useEffect(() => {
    if (!loading && mealPlanChanged && list && !generating) {
      // Only auto-sync once per generation cycle
      const generatedAt = list.generated_at ?? "";
      if (lastSyncedAt.current !== generatedAt) {
        lastSyncedAt.current = generatedAt;
        handleAutoGenerate();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, mealPlanChanged, list?.generated_at]);

  async function handleAutoGenerate() {
    setGenerating(true);
    try {
      const res = await fetch("/api/grocery-list", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date_start: dateRange.start, date_end: dateRange.end }),
      });
      if (!res.ok) return;
      const data = await res.json();
      // Hydrate SWR cache straight from the POST response instead of firing a
      // redundant second GET /api/grocery-list round-trip.
      void mutateGrocery(
        (cur: Record<string, unknown> | undefined) => ({
          ...(cur ?? {}),
          list: data.list,
          items: data.items,
          meal_plan_changed: false,
        }),
        { revalidate: false }
      );
    } catch {
      // Silently fail
    } finally {
      setGenerating(false);
    }
  }

  // ── Generate / regenerate ──────────────────────────────────────────────────
  async function handleGenerate() {
    setGenerating(true);
    setError("");
    try {
      const res = await fetch("/api/grocery-list", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date_start: dateRange.start, date_end: dateRange.end }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      void mutateGrocery(
        (cur: Record<string, unknown> | undefined) => ({
          ...(cur ?? {}),
          list: data.list,
          items: data.items,
          meal_plan_changed: false,
        }),
        { revalidate: false }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate");
    } finally {
      setGenerating(false);
    }
  }

  // ── Remove meal (optimistic — instant UI, background regenerate) ────────────
  async function handleRemoveMeal(planId: string) {
    // Find the meal being removed to know which recipe it references
    const removedMeal = meals.find((m) => m.id === planId);
    const removedRecipeTitle = removedMeal?.recipe?.title;

    // Optimistically: remove meal from local list and its grocery items
    const optimistic = groceryData ? {
      ...groceryData,
      meals: (groceryData.meals ?? []).filter((m: MealPlanSummaryItem) => m.id !== planId),
      // If this was the only meal using a recipe, remove those grocery items too
      ...(removedRecipeTitle ? {
        items: (groceryData.items ?? []).map((item: GroceryItemType) => {
          if (!item.recipe_sources?.includes(removedRecipeTitle)) return item;
          // Check if other remaining meals also use this recipe
          const otherMealsWithRecipe = (groceryData.meals ?? []).filter(
            (m: MealPlanSummaryItem) => m.id !== planId && m.recipe?.title === removedRecipeTitle
          );
          if (otherMealsWithRecipe.length > 0) return item;
          // This was the only meal with this recipe — remove or update recipe_sources
          const newSources = item.recipe_sources.filter((s: string) => s !== removedRecipeTitle);
          if (newSources.length === 0) return null; // remove entirely
          return { ...item, recipe_sources: newSources };
        }).filter(Boolean),
      } : {}),
    } : undefined;
    mutateGrocery(optimistic, false);

    // Delete the meal plan, then regenerate grocery list so DB stays in sync
    try {
      const removeRes = await fetch("/api/meal-plan/remove", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan_id: planId }),
      });
      if (!removeRes.ok) throw new Error("Remove failed");

      // Regenerate grocery list in background to sync DB items with current meals
      await fetch("/api/grocery-list", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date_start: dateRange.start, date_end: dateRange.end }),
      });
      // Revalidate to pick up the regenerated list
      await mutateGrocery();
    } catch {
      // Revert on failure
      mutateGrocery();
    }
  }

  // ── Toggle checked (optimistic) ───────────────────────────────────────────
  async function handleToggle(id: string, checked: boolean) {
    const optimistic = groceryData ? {
      ...groceryData,
      items: groceryData.items?.map((i: GroceryItemType) => i.id === id ? { ...i, checked } : i) ?? [],
      householdItems: groceryData.householdItems?.map((i: HouseholdGroceryItem) => i.id === id ? { ...i, checked } : i) ?? [],
    } : undefined;
    mutateGrocery(optimistic, false);

    try {
      await fetch("/api/grocery-list/items", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, checked }),
      });
    } catch {
      await mutateGrocery();
    }
  }

  // ── Save edit (optimistic) ─────────────────────────────────────────────────
  async function handleSaveEdit(
    id: string,
    changes: { name?: string; amount?: string | null; unit?: string | null; category?: string | null }
  ) {
    if (groceryData) {
      const patch = (i: GroceryItemType) =>
        i.id === id
          ? {
              ...i,
              ...(changes.name !== undefined ? { name_override: changes.name } : {}),
              ...(changes.amount !== undefined ? { amount_override: changes.amount } : {}),
              ...(changes.unit !== undefined ? { unit_override: changes.unit } : {}),
              ...(changes.category !== undefined ? { category_override: changes.category } : {}),
            }
          : i;
      void mutateGrocery(
        {
          ...groceryData,
          items: (groceryData.items ?? []).map(patch),
          householdItems: (groceryData.householdItems ?? []).map(patch),
        },
        false
      );
    }
    try {
      const res = await fetch("/api/grocery-list/items", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...changes }),
      });
      if (!res.ok) await mutateGrocery();
    } catch {
      await mutateGrocery();
    }
  }

  // ── Delete item (optimistic) ──────────────────────────────────────────────
  async function handleDelete(id: string) {
    const optimistic = groceryData ? {
      ...groceryData,
      items: (groceryData.items ?? []).filter((i: GroceryItemType) => i.id !== id),
      householdItems: (groceryData.householdItems ?? []).filter((i: HouseholdGroceryItem) => i.id !== id),
    } : undefined;
    mutateGrocery(optimistic, false);

    try {
      await fetch("/api/grocery-list/items", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
    } catch {
      await mutateGrocery();
    }
  }

  // ── Add custom item ────────────────────────────────────────────────────────
  function handleItemAdded(item: GroceryItemType) {
    const optimistic = groceryData ? {
      ...groceryData,
      items: [...(groceryData.items ?? []), item],
    } : undefined;
    mutateGrocery(optimistic, false);
    if (!list) mutateGrocery();
  }

  // ── Estimate cost ──────────────────────────────────────────────────────────
  async function handleEstimateCost() {
    const buyItems = activeItems.filter((i) => !i.checked);
    if (buyItems.length === 0) return;
    setEstimating(true);
    setCostEstimate(null);
    try {
      const res = await fetch("/api/grocery-list/estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: buyItems.map((i) => ({
            name: i.name_override ?? i.name,
            amount: i.amount_override ?? i.amount,
            unit: i.unit_override ?? i.unit,
            category: i.category_override ?? i.category,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setCostEstimate(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to estimate cost");
    } finally {
      setEstimating(false);
    }
  }

  // ── Derived display data ───────────────────────────────────────────────────
  // Build set of recipe titles from excluded meals
  const excludedRecipeTitles = useMemo(() => {
    const titles = new Set<string>();
    for (const meal of meals) {
      if (excludedMealIds.has(meal.id) && meal.recipe?.title) {
        // Only exclude if ALL meals for this recipe are excluded
        const otherMeals = meals.filter(
          (m) => m.recipe?.title === meal.recipe?.title && !excludedMealIds.has(m.id)
        );
        if (otherMeals.length === 0) titles.add(meal.recipe.title);
      }
    }
    return titles;
  }, [meals, excludedMealIds]);

  // Active meals (non-excluded) for display and stats
  const activeMeals = useMemo(() => meals.filter((m) => !excludedMealIds.has(m.id)), [meals, excludedMealIds]);

  // Group meals by recipe so leftovers (one cook, multiple slots) render as a
  // single card with the days combined in the badge — matches the grocery
  // dedup model where each recipe contributes one shopping run.
  const groupedMeals = useMemo(() => {
    const groups = new Map<string, MealPlanSummaryItem[]>();
    for (const m of meals) {
      const key = m.recipe?.id ?? m.id;
      const existing = groups.get(key);
      if (existing) existing.push(m);
      else groups.set(key, [m]);
    }
    return [...groups.values()];
  }, [meals]);

  // How many groups have at least one non-excluded meal — drives the
  // "Meals (N)" header count after dedup.
  const groupedActiveCount = useMemo(
    () => groupedMeals.filter((g) => g.some((m) => !excludedMealIds.has(m.id))).length,
    [groupedMeals, excludedMealIds],
  );

  // The household grocery list is shared (single canonical owner) — `items`
  // already contains the full deduped list, no need to merge householdItems.
  const allItems: HouseholdGroceryItem[] = items;

  // Items filtered by exclusions only (not by checked state — tabs handle display)
  const activeItems = useMemo(() => {
    return allItems.filter((item) => {
      if (excludedRecipeTitles.size > 0 && item.recipe_sources?.length) {
        const hasActiveSource = item.recipe_sources.some((s: string) => !excludedRecipeTitles.has(s));
        if (!hasActiveSource) return false;
      }
      return true;
    });
  }, [allItems, excludedRecipeTitles]); // eslint-disable-line react-hooks/exhaustive-deps

  // Unified single-list view: every item stays in place; checked rows render
  // with the brand strike-through line so the user sees what's already done.
  const filteredItems = activeItems;

  // Auto-fetch cost summary with debounce + in-memory cache so checking items
  // off rapidly in the grocery store never spams POST /api/grocery-list/cost.
  const toBuyItems = useMemo(() => activeItems.filter((i) => !i.checked), [activeItems]);
  const toBuySignature = useMemo(
    () =>
      toBuyItems
        .map((i) => `${(i.name_override ?? i.name).toLowerCase()}|${i.amount_override ?? i.amount ?? ""}|${i.unit_override ?? i.unit ?? ""}`)
        .sort()
        .join(";"),
    [toBuyItems]
  );
  useEffect(() => {
    if (toBuyItems.length === 0) { setCostSummary(null); setCostLoading(false); return; }
    const cached = costEstimateCache.get(toBuySignature);
    if (cached) {
      setCostSummary(cached);
      setCostLoading(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      setCostLoading(true);
      fetch("/api/grocery-list/cost", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: toBuyItems.map((i) => ({
            name: i.name_override ?? i.name,
            amount: i.amount_override ?? i.amount,
            unit: i.unit_override ?? i.unit,
            category: i.category_override ?? i.category,
          })),
        }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (!cancelled && data.total_low != null) {
            const summary = {
              total_low: data.total_low,
              total_high: data.total_high,
              annual_cashback: data.annual_cashback,
            };
            costEstimateCache.set(toBuySignature, summary);
            setCostSummary(summary);
          }
        })
        .catch(() => {})
        .finally(() => { if (!cancelled) setCostLoading(false); });
    }, 600);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toBuySignature]);

  // Group by category — use canonical key so legacy aliases collapse together
  const groupedByCategory = useMemo(() => {
    const map = new Map<string, HouseholdGroceryItem[]>();
    for (const item of filteredItems) {
      const raw = item.category_override ?? item.category ?? "other";
      const cat = canonicalUiCategory(raw);
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(item);
    }
    return [...map.entries()].sort(([a], [b]) => categorySort(a) - categorySort(b));
  }, [filteredItems]);

  // Group by meal/recipe
  const groupedByMeal = useMemo(() => {
    const map = new Map<string, HouseholdGroceryItem[]>();
    for (const item of filteredItems) {
      if (item.is_custom || !item.recipe_sources?.length) {
        const key = "__custom__";
        if (!map.has(key)) map.set(key, []);
        map.get(key)!.push(item);
      } else {
        for (const source of item.recipe_sources) {
          if (!map.has(source)) map.set(source, []);
          map.get(source)!.push(item);
        }
      }
    }
    // Sort: recipe names alphabetically, custom at end
    return [...map.entries()].sort(([a], [b]) => {
      if (a === "__custom__") return 1;
      if (b === "__custom__") return -1;
      return a.localeCompare(b);
    });
  }, [filteredItems]);

  const grouped = groupMode === "category" ? groupedByCategory : groupedByMeal;

  const toBuyCount = allItems.filter((i) => !i.checked).length;


  // Navigate week with smart preset detection
  function navigateWeek(days: number) {
    const newStart = addDays(dateRange.start, days);
    const thisWeekStart = getMonday(new Date());
    const nextWeekStart = addDays(thisWeekStart, 7);
    if (newStart === thisWeekStart) {
      setRangePreset("this_week");
    } else if (newStart === nextWeekStart) {
      setRangePreset("next_week");
    } else {
      setRangePreset("custom");
      setCustomRange({ start: newStart, end: addDays(newStart, 6) });
    }
  }

  // Week label for nav bar (e.g. "Mar 30 – Apr 5")
  const weekLabel = useMemo(() => {
    const s = new Date(dateRange.start + "T12:00:00");
    const e = new Date(dateRange.end + "T12:00:00");
    const sm = s.toLocaleDateString("en-US", { month: "short" });
    const em = e.toLocaleDateString("en-US", { month: "short" });
    return s.getMonth() === e.getMonth()
      ? `${sm} ${s.getDate()}\u2013${e.getDate()}`
      : `${sm} ${s.getDate()} \u2013 ${em} ${e.getDate()}`;
  }, [dateRange.start, dateRange.end]);

  return (
    <div className="pb-24" style={{ background: SURFACE, backgroundImage: "radial-gradient(rgba(23,20,16,0.05) 1px, transparent 1px)", backgroundSize: "13px 13px", minHeight: "100%" }}>

      {/* ── Header: week navigation bar (matches Meal Plan) ────────────── */}
      <div className="px-4 pt-3 pb-2">
        <div className="flex items-center justify-between mb-2 max-w-3xl mx-auto">
          {/* Left: prev arrow + week label + next arrow + calendar icon */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => navigateWeek(-7)}
              className="w-7 h-7 flex items-center justify-center rounded-full transition-colors active:bg-black/5"
              style={{ color: INK_SOFT }}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <span className="text-base whitespace-nowrap" style={{ color: INK, fontFamily: DISPLAY, fontWeight: 700, letterSpacing: "-0.01em" }}>{weekLabel}</span>
            <button
              onClick={() => navigateWeek(7)}
              className="w-7 h-7 flex items-center justify-center rounded-full transition-colors active:bg-black/5"
              style={{ color: INK_SOFT }}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>

            {/* Calendar icon with dropdown */}
            <div className="relative">
              <button
                onClick={() => setRangePickerOpen((v) => !v)}
                className="w-7 h-7 flex items-center justify-center rounded-lg transition-colors active:bg-black/5"
                style={{ color: rangePickerOpen ? TOMATO : INK_SOFT, background: rangePickerOpen ? CREAM_WARM : "transparent" }}
                aria-label="Select date range"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <rect x="3" y="4" width="18" height="18" rx="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 2v4M8 2v4M3 10h18" />
                </svg>
              </button>

              {rangePickerOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setRangePickerOpen(false)} />
                  <div
                    className="absolute right-0 top-full mt-1.5 w-56 overflow-hidden z-50 py-1"
                    style={{ background: PAPER, borderRadius: 16, border: `2.5px solid ${INK}`, boxShadow: `4px 5px 0 ${INK}` }}
                  >
                    {(["this_week", "next_week", "custom"] as RangePreset[]).map((preset) => (
                      <button
                        key={preset}
                        onClick={() => {
                          setRangePreset(preset);
                          if (preset !== "custom") setRangePickerOpen(false);
                        }}
                        className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${
                          rangePreset === preset
                            ? "font-bold"
                            : "active:bg-black/5"
                        }`}
                      >
                        {preset === "this_week" ? "This week" : preset === "next_week" ? "Next week" : "Custom range"}
                      </button>
                    ))}

                    {rangePreset === "custom" && (
                      <div className="px-4 pb-3 pt-1 space-y-2" style={{ borderTop: `1.5px solid ${INK}` }}>
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.14em] mb-1" style={{ color: INK_MUTED, fontWeight: 700 }}>From</label>
                          <input
                            type="date"
                            value={customRange.start}
                            onChange={(e) => {
                              const start = e.target.value;
                              setCustomRange((r) => ({ start, end: r.end < start ? addDays(start, 6) : r.end }));
                            }}
                            className="w-full text-xs px-2.5 py-1.5 outline-none" style={{ background: PAPER, color: INK, border: `2px solid ${INK}`, borderRadius: 9 }}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.14em] mb-1" style={{ color: INK_MUTED, fontWeight: 700 }}>To</label>
                          <input
                            type="date"
                            value={customRange.end}
                            min={customRange.start}
                            onChange={(e) => setCustomRange((r) => ({ ...r, end: e.target.value }))}
                            className="w-full text-xs px-2.5 py-1.5 outline-none" style={{ background: PAPER, color: INK, border: `2px solid ${INK}`, borderRadius: 9 }}
                          />
                        </div>
                        <button
                          onClick={() => setRangePickerOpen(false)}
                          className="w-full text-xs py-1.5 active:scale-95 transition-transform" style={{ background: TOMATO, color: PAPER, fontFamily: DISPLAY, fontWeight: 700, border: `2px solid ${INK}`, borderRadius: 9 }}
                        >
                          Apply
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right: filter — single-tap toggle that cycles between By Meal
              (default) and By Category. Lives in the date row so the page
              breaks cleanly into filters → recipes → list. */}
          {!loading && (
            <button
              onClick={() => setGroupMode((m) => (m === "meal" ? "category" : "meal"))}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-medium tracking-tight transition-all active:scale-95"
              style={{ background: "var(--cream-warm, #EFE5D2)", color: "var(--ink-soft, #4A4742)" }}
              aria-label={`Group by ${groupMode === "meal" ? "category" : "meal"}`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
              </svg>
              {groupMode === "meal" ? "Meals" : "Category"}
            </button>
          )}
        </div>
      </div>

      {/* Centered content container */}
      <div className="max-w-3xl mx-auto">

      {error && (
        <div className="mx-4 mt-3 px-4 py-2.5 text-sm" style={{ background: "rgba(229,70,46,0.12)", color: TOMATO_DARK, border: `2px solid ${INK}`, borderRadius: 12 }}>
          {error}
        </div>
      )}

      {/* ── Meal Plan Summary ──────────────────────────────────────────────── */}
      {!loading && (
        <div className="mx-4 mt-2">
          <button
            onClick={() => setMealsExpanded((v) => !v)}
            className="flex items-center gap-2 w-full text-left py-2"
          >
            <h2 className="uppercase" style={{ fontFamily: "var(--font-mono, 'Geist Mono', monospace)", fontSize: "11px", fontWeight: 500, letterSpacing: "0.15em", color: "var(--ink-soft, #4A4742)" }}>
              Meals ({groupedActiveCount})
            </h2>
            <svg
              className={`w-3.5 h-3.5 transition-transform ${mealsExpanded ? "rotate-180" : ""}`}
              style={{ color: INK_MUTED }}
              fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {mealsExpanded && (
            <div className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4 snap-x snap-mandatory" style={{ scrollbarWidth: "none", WebkitOverflowScrolling: "touch" }}>
              {groupedMeals.map((group) => {
                const primary = group[0];
                const groupKey = primary.recipe?.id ?? primary.id;
                const allMealIds = group.map((m) => m.id);
                const isExcluded = group.every((m) => excludedMealIds.has(m.id));
                const isHousehold = group.some((m) => m.is_household);

                const handleExclude = () => {
                  if (isHousehold) {
                    setExcludedMealIds((prev) => {
                      const n = new Set(prev);
                      for (const id of allMealIds) n.add(id);
                      return n;
                    });
                  } else {
                    // One cook → remove every slot it covers.
                    for (const id of allMealIds) handleRemoveMeal(id);
                  }
                };
                const handleUnExclude = () => setExcludedMealIds((prev) => {
                  const n = new Set(prev);
                  for (const id of allMealIds) n.delete(id);
                  return n;
                });

                // Combine day labels and meal types across the slots so the
                // user sees both the cook event and where the leftovers land.
                const dayLabel = [...new Set(group.map((m) => getDayLabel(m.planned_date)))].join(" · ");
                const mealTypes = [...new Set(group.map((m) => m.meal_type).filter(Boolean))];
                const ownerName = group.find((m) => m.owner_name)?.owner_name;
                const metaText = isHousehold && ownerName
                  ? `${mealTypes.join(" · ")} · ${ownerName}`
                  : mealTypes.join(" · ") || undefined;

                return (
                  <div
                    key={groupKey}
                    className="flex-shrink-0 snap-start"
                    style={{ width: 152 }}
                  >
                    <SharedRecipeCard
                      title={primary.recipe?.title ?? ""}
                      imageUrl={primary.recipe?.image_url ?? null}
                      mealType={primary.meal_type ?? null}
                      metaText={metaText}
                      excluded={isExcluded}
                      onUnExclude={handleUnExclude}
                      topLeftBadge={
                        <span
                          className="text-[9.5px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-black/25 text-white backdrop-blur-md leading-none"
                        >
                          {dayLabel}
                        </span>
                      }
                      actions={
                        !isExcluded
                          ? [
                              {
                                icon: (
                                  <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                  </svg>
                                ),
                                onClick: handleExclude,
                                label: `Remove ${primary.recipe?.title}`,
                              },
                            ]
                          : []
                      }
                    />
                  </div>
                );
              })}
              {/* + Add meal card */}
              <button
                onClick={() => router.push("/meal-plan")}
                className="flex-shrink-0 snap-start rounded-2xl overflow-hidden flex flex-col items-center justify-center gap-2 transition-transform active:scale-[0.98]"
                style={{ width: 152, minHeight: 152, background: PAPER, border: "2px dashed #171410" }}
              >
                <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: LIME, border: "2px solid #171410" }}>
                  <svg className="w-5 h-5" style={{ color: INK }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                  </svg>
                </div>
                <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 13, color: INK }}>Add meal</span>
              </button>
            </div>
          )}
        </div>
      )}


      {/* ── List header + filter + view toggle ─────────────────────────── */}
      {!loading && (
        <div className="mx-4 mt-4 mb-1 flex items-center justify-between gap-3">
          <h2 className="uppercase" style={{ fontFamily: "var(--font-mono, 'Geist Mono', monospace)", fontSize: "11px", fontWeight: 500, letterSpacing: "0.15em", color: "var(--ink-soft, #4A4742)" }}>
            List ({toBuyCount})
          </h2>
          {toBuyCount > 0 && (
            <button
              onClick={() => setOrderOnlineOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs active:scale-[0.97] transition-transform"
              style={{ background: TOMATO, color: PAPER, fontFamily: DISPLAY, fontWeight: 700, border: `2px solid ${INK}`, boxShadow: `2px 2px 0 ${INK}` }}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.3 2.3c-.6.6-.2 1.7.7 1.7H17M17 17a2 2 0 100 4 2 2 0 000-4zM9 19a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              Order online
            </button>
          )}
        </div>
      )}

      {/* ── Cost + Savings Bar ─────────────────────────────────────────────── */}
      {costSummary && toBuyItems.length > 0 && (() => {
        const weeklyAvg = (costSummary.total_low + costSummary.total_high) / 2;
        const thisRunSavings = Math.round(weeklyAvg * 0.02 * 100) / 100;
        const annualSavings = costSummary.annual_cashback;
        const progressPct = Math.min((thisRunSavings / annualSavings) * 100, 100);
        return (
          <div className="mx-4 mt-3 mb-2 p-4" style={{ background: PAPER, borderRadius: 16, border: `2.5px solid ${INK}`, boxShadow: `4px 5px 0 ${INK}` }}>
            {/* Estimated cost */}
            <div className="flex items-baseline justify-between mb-3">
              <p className="text-[10px] uppercase tracking-[0.16em]" style={{ color: INK_MUTED, fontWeight: 700 }}>This week&apos;s groceries</p>
              <p className="tabular-nums" style={{ color: INK, fontFamily: DISPLAY, fontWeight: 700, fontSize: 17 }}>
                ${Math.round(costSummary.total_low)}&ndash;${Math.round(costSummary.total_high)}
              </p>
            </div>

            {/* Savings — this run on left, annual on right */}
            <div className="flex items-baseline justify-between mb-1.5">
              <p className="text-xs tabular-nums" style={{ color: INK_SOFT, fontWeight: 700 }}>
                +${thisRunSavings.toFixed(2)} this run
              </p>
              <p className="text-sm" style={{ color: INK, fontFamily: DISPLAY, fontWeight: 700 }}>
                ${Math.round(annualSavings).toLocaleString()}<span className="text-xs" style={{ color: INK_SOFT, fontWeight: 700 }}>/year</span>
              </p>
            </div>

            {/* Progress bar */}
            <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: CREAM_WARM, border: `1.5px solid ${INK}` }}>
              <div
                className="h-full rounded-full transition-all duration-700 ease-out"
                style={{
                  width: `${progressPct}%`,
                  background: LIME,
                }}
              />
            </div>
            <p className="text-[10px] mt-1.5" style={{ color: INK_MUTED }}>Earn back on every grocery run &middot; Updates as you plan</p>
          </div>
        );
      })()}
      {costLoading && toBuyItems.length > 0 && !costSummary && (
        <div className="mx-4 mt-3 mb-2 p-3.5 flex items-center justify-center gap-2" style={{ background: PAPER, borderRadius: 16, border: `2.5px solid ${INK}`, boxShadow: `4px 5px 0 ${INK}` }}>
          <div className="w-3.5 h-3.5 border-2 border-[var(--ink)] border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-medium" style={{ color: INK_MUTED }}>Calculating cost…</span>
        </div>
      )}

      {/* ── Content ─────────────────────────────────────────────────────────── */}
      {loading ? (
        <div className="mx-4 mt-3 space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="rounded-3xl overflow-hidden" style={{ boxShadow: "0 2px 16px rgba(0,0,0,0.06)" }}>
              <div className="p-4" style={{ background: PAPER }}>
                <div className="h-2.5 w-20 skeleton-warm rounded-full mb-4" />
                <div className="space-y-3">
                  {[1, 2].map((m) => (
                    <div key={m} className="flex items-center gap-3">
                      <div className="w-5 h-5 rounded-lg skeleton-warm flex-shrink-0" />
                      <div className="h-2.5 flex-1 skeleton-warm rounded-full" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

      ) : grouped.length === 0 ? (
        <div className="mx-4 mt-3 text-center py-8">
          <p style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 20, color: INK, marginBottom: 4 }}>
            Nothing to grab yet
          </p>
          <p style={{ fontFamily: HAND, fontSize: 17, color: TOMATO, padding: "0 1.5rem", lineHeight: 1.45 }}>
            add meals to your plan and your list builds itself
          </p>
        </div>

      ) : (
        /* Grouped list */
        <div className="mx-4 mt-3 space-y-3">
          {grouped.map(([groupKey, groupItems], gi) => {
            const isExpanded = expandedGroups.has(groupKey);
            const toggleGroup = () => setExpandedGroups((prev) => {
              const next = new Set(prev);
              if (next.has(groupKey)) next.delete(groupKey);
              else next.add(groupKey);
              return next;
            });

            return (
              <div
                key={groupKey}
                className="rounded-2xl overflow-hidden"
                style={{
                  background: PAPER,
                  border: "2px solid #171410",
                  boxShadow: "0 8px 18px rgba(23,20,16,0.14)",
                  animation: `fadeSlideUp 0.4s cubic-bezier(0.16,1,0.3,1) ${gi * 60}ms both`,
                }}
              >
                {/* Section header — tap to expand/collapse. Marco mono
                    uppercase tracked label, no emoji glyph. */}
                <button
                  onClick={toggleGroup}
                  className="w-full flex items-center justify-between px-4 pt-3.5 pb-2"
                >
                  <div className="flex items-center gap-2">
                    <h3
                      className="uppercase"
                      style={{
                        fontFamily: "var(--font-mono, 'Geist Mono', monospace)",
                        fontSize: "11px",
                        fontWeight: 500,
                        letterSpacing: "0.15em",
                        color: "var(--ink-soft, #4A4742)",
                      }}
                    >
                      {groupMode === "category"
                        ? categoryLabel(groupKey)
                        : groupKey === "__custom__"
                          ? "Custom & Added"
                          : groupKey
                      }
                    </h3>
                    <span
                      className="rounded-full"
                      style={{
                        fontFamily: "var(--font-mono, 'Geist Mono', monospace)",
                        fontSize: "10px",
                        fontWeight: 500,
                        padding: "2px 7px",
                        background: "var(--cream-warm, #EFE5D2)",
                        color: "var(--ink-soft, #4A4742)",
                        letterSpacing: "0.05em",
                      }}
                    >
                      {groupItems.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {/* + Add item to this category */}
                    <span
                      role="button"
                      onClick={(e) => { e.stopPropagation(); setAddSheetOpen(true); }}
                      className="w-7 h-7 flex items-center justify-center rounded-full active:bg-black/5 transition-colors"
                      style={{ color: "var(--ink-soft, #4A4742)" }}
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                      </svg>
                    </span>
                    {/* Chevron */}
                    <svg
                      className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`}
                      style={{ color: "var(--ink-soft, #4A4742)", opacity: 0.55 }}
                      fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </button>
                {/* Items — collapsible */}
                {isExpanded && (
                  <div className="px-3 pb-2 space-y-0.5">
                    {groupItems.map((item) => (
                      <GroceryItem
                        key={item.id}
                        item={item}
                        onToggle={handleToggle}
                        onEdit={setEditItem}
                        onDelete={handleDelete}
                        ownerName={item.owner_name}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {/* Cost estimate result */}
          {costEstimate && (
            <div
              className="overflow-hidden"
              style={{ background: PAPER, borderRadius: 20, border: `2.5px solid ${INK}`, boxShadow: `4px 5px 0 ${INK}` }}
            >
              <div className="px-4 pt-4 pb-2">
                <div className="flex items-center justify-between">
                  <h3 className="uppercase" style={{ fontFamily: "var(--font-mono, 'Geist Mono', monospace)", fontSize: "11px", fontWeight: 500, letterSpacing: "0.15em", color: "var(--ink-soft, #4A4742)" }}>
                    Estimated Cost
                  </h3>
                  <button
                    onClick={() => setCostEstimate(null)}
                    className="w-6 h-6 flex items-center justify-center rounded-full active:bg-black/5 transition-colors"
                    style={{ color: INK_MUTED }}
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
                <div className="flex items-baseline gap-1 mt-2">
                  <span style={{ color: INK, fontFamily: DISPLAY, fontWeight: 700, fontSize: 26 }}>
                    ${costEstimate.total_low.toFixed(0)}
                  </span>
                  <span className="text-lg font-medium" style={{ color: INK_MUTED }}>
                    &ndash; ${costEstimate.total_high.toFixed(0)}
                  </span>
                </div>
                {costEstimate.notes && (
                  <p className="text-[11px] mt-1" style={{ color: INK_MUTED }}>{costEstimate.notes}</p>
                )}
              </div>
              <div className="px-4 pb-2 pt-1">
                {costEstimate.items.map((ci, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between py-1.5"
                    style={idx < costEstimate.items.length - 1 ? { borderBottom: "1.5px solid rgba(23,20,16,0.12)" } : undefined}
                  >
                    <span className="text-[13px] capitalize truncate flex-1 min-w-0 mr-2" style={{ color: INK_SOFT }}>
                      {ci.name}
                    </span>
                    <span className="text-[12px] flex-shrink-0 tabular-nums" style={{ color: INK_MUTED }}>
                      ${ci.estimate_low.toFixed(2)} &ndash; ${ci.estimate_high.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
              {/* Online ordering teaser */}
              <div className="px-4 pb-4 pt-2">
                <div
                  className="w-full flex items-center justify-center gap-2.5 py-3 rounded-2xl"
                  style={{ background: CREAM_WARM }}
                >
                  <svg className="w-4.5 h-4.5" fill="none" viewBox="0 0 24 24" stroke={INK_MUTED} strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z" />
                  </svg>
                  <span className="text-sm font-medium" style={{ color: INK_MUTED }}>Online ordering coming soon</span>
                </div>
              </div>
            </div>
          )}

        </div>
      )}

      </div>{/* close max-w-3xl container */}

      {/* Generating indicator — inline, non-blocking */}
      {generating && (
        <div className="mx-4 mt-3 flex items-center justify-center gap-2 py-4">
          <div className="w-4 h-4 border-2 border-[var(--ink)] border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-medium" style={{ color: INK_SOFT }}>Updating list…</p>
        </div>
      )}

      {/* Sheets — conditionally mounted so chunks stay out of initial load */}
      {addSheetOpen && (
        <AddItemSheet
          isOpen={addSheetOpen}
          listId={list?.id ?? null}
          dateStart={dateRange.start}
          dateEnd={dateRange.end}
          onClose={() => setAddSheetOpen(false)}
          onAdd={handleItemAdded}
        />
      )}

      {editItem && (
        <EditItemSheet
          item={editItem}
          onClose={() => setEditItem(null)}
          onSave={handleSaveEdit}
          onDelete={handleDelete}
        />
      )}

      {orderOnlineOpen && (
        <OrderOnlineSheet
          isOpen={orderOnlineOpen}
          onClose={() => setOrderOnlineOpen(false)}
          items={allItems}
        />
      )}
    </div>
  );
}
