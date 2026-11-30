"use client";

import { useEffect, useState, useMemo, Suspense } from "react";
import dynamic from "next/dynamic";
import { useSearchParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useRecipes, useMealPlans, useHouseholdSize } from "@/lib/hooks/use-data";
import ScheduleScreen from "@/components/meal-plan/ScheduleScreen";
import type { DayAssignment } from "@/components/meal-plan/AssignDaysScreen";
import PageHeader from "@/components/layout/PageHeader";
import KitchenSurface from "@/components/layout/KitchenSurface";
import type { MealPlan, Recipe } from "@/types";
import { useToast } from "@/components/ui/Toast";

// Wizard steps are lazy-loaded so the default Schedule view stays light.
const ChooseMealsScreen = dynamic(() => import("@/components/meal-plan/ChooseMealsScreen"), { ssr: false });
const ReviewMealsScreen = dynamic(() => import("@/components/meal-plan/ReviewMealsScreen"), { ssr: false });
const AssignDaysScreen = dynamic(() => import("@/components/meal-plan/AssignDaysScreen"), { ssr: false });

function getMonday(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function formatDateKey(d: Date): string {
  return d.toISOString().split("T")[0];
}

export default function MealPlanPage() {
  return (
    <Suspense>
      <MealPlanInner />
    </Suspense>
  );
}

function MealPlanInner() {
  const searchParams = useSearchParams();
  const router = useRouter();

  // ─── Step flow ───────────────────────────────────────────────────────────────
  // Default: step 3 (Schedule) — the app's main surface
  // If ?step=build, start in build mode (e.g. returning from recipe detail)
  const [step, setStep] = useState<1 | 2 | "assign" | 3>(() => {
    const stepParam = searchParams.get("step");
    if (stepParam === "build") return 1;
    return 3;
  });

  // Which week the calendar is currently showing — jump to ?date= param if present
  const [calendarWeek, setCalendarWeek] = useState<Date>(() => {
    const dateParam = searchParams.get("date");
    if (dateParam) {
      const d = new Date(dateParam + "T12:00:00");
      if (!isNaN(d.getTime())) return getMonday(d);
    }
    return getMonday(new Date());
  });

  // The week we're currently planning meals for
  const [planningWeek, setPlanningWeek] = useState<string>(() =>
    formatDateKey(getMonday(new Date()))
  );

  // Per-week recipe picks: weekKey → recipe IDs selected in the Build flow
  const [weekPicks, setWeekPicks] = useState<Record<string, string[]>>({});

  // Recipes selected during the current Build flow pass
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const { showToast } = useToast();

  // ─── Data (SWR-cached) ───────────────────────────────────────────────────────
  const dateRange = useMemo(() => {
    const monday = getMonday(new Date());
    const start = new Date(monday);
    start.setDate(start.getDate() - 28);
    const end = new Date(monday);
    end.setDate(end.getDate() + 35);
    return {
      startStr: start.toISOString().split("T")[0],
      endStr: end.toISOString().split("T")[0],
    };
  }, []);

  // Household size for default servings (SWR-cached across navigations)
  const { data: householdSize = 2 } = useHouseholdSize();

  const { data: recipesData = [], isLoading: recipesLoading } = useRecipes();
  const recipes: Recipe[] = recipesData;
  const {
    data: mealPlanData,
    isLoading: plansLoading,
    mutate: mutateMealPlans,
  } = useMealPlans(dateRange.startStr, dateRange.endStr);

  const mealPlans: MealPlan[] = mealPlanData?.plans ?? [];
  const householdPlans: MealPlan[] = mealPlanData?.householdPlans ?? [];
  const loading = recipesLoading || plansLoading;
  const [error, setError] = useState("");

  // ─── Scroll to specific day after loading (from ?date= param) ────────────────
  const scrollTargetDate = searchParams.get("date");
  useEffect(() => {
    if (!scrollTargetDate || loading) return;
    const rafId = requestAnimationFrame(() => {
      document.getElementById(`day-${scrollTargetDate}`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => cancelAnimationFrame(rafId);
  }, [loading, scrollTargetDate]);

  const supabase = createClient();

  // ─── Derived ─────────────────────────────────────────────────────────────────
  const currentWeekPickIds: string[] = weekPicks[formatDateKey(calendarWeek)] || [];
  const selectedRecipes = recipes.filter((r) => selectedIds.has(r.id));

  // ─── Handlers ────────────────────────────────────────────────────────────────
  function handleToggleRecipe(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handlePlanThisWeek(preSelectedRecipeId?: string) {
    const weekKey = formatDateKey(calendarWeek);
    setPlanningWeek(weekKey);
    const existing = new Set(weekPicks[weekKey] || []);
    // If a recipe was pre-selected from AddMealSheet, include it
    if (preSelectedRecipeId) existing.add(preSelectedRecipeId);
    setSelectedIds(existing);
    setStep(1);
  }

  function handleBuildSchedule() {
    setStep("assign");
  }

  async function handleAssignDone(assignments: DayAssignment[]) {
    await Promise.all(
      assignments.flatMap((a) =>
        a.mealTypes.map((mt) => handleCalendarAdd(a.recipeId, a.dates, mt, a.servings, true))
      )
    );
    await mutateMealPlans();
    // Count total meal slots scheduled
    const totalSlots = assignments.reduce((sum, a) => sum + a.dates.length * a.mealTypes.length, 0);
    setSelectedIds(new Set());
    setStep(3);
    // Fire toast after step transition settles
    setTimeout(() => {
      showToast(`🎉 ${totalSlots} meal${totalSlots !== 1 ? "s" : ""} scheduled for this week!`, {
        action: {
          label: "View grocery list",
          onClick: () => router.push("/grocery"),
        },
      });
    }, 400);
  }

  async function handleCalendarAdd(
    recipeId: string,
    dates: string[],
    mealType: string,
    servings?: number,
    skipRevalidate = false,
  ) {
    // Server-side add (so the tomato award can't be farmed via direct DB writes).
    const res = await fetch("/api/meal-plan/add", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipe_id: recipeId, dates, meal_type: mealType, servings }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data?.error || "Couldn't add to your plan.");
      return;
    }
    const data = await res.json().catch(() => ({}));
    if (!skipRevalidate) await mutateMealPlans();
    // Single-add "added to plan" toast is handled by AddMealSheet; here we surface
    // only the tomato earn (silent when capped/deduped).
    if (data?.awarded && data?.tomatoesEarned > 0) {
      showToast(`🍅 +${data.tomatoesEarned}`, { variant: "success" });
      window.dispatchEvent(new CustomEvent("tomatoes:earned", { detail: { balance: data.tomatoBalance } }));
    }
  }

  async function handleEditMealSave(
    planId: string,
    updates: { meal_type?: string; recipe_id?: string; servings?: number }
  ) {
    // Optimistically apply the edit to SWR cache for instant feedback.
    if (mealPlanData) {
      const nextRecipe = updates.recipe_id ? recipes.find((r) => r.id === updates.recipe_id) : undefined;
      void mutateMealPlans(
        {
          ...mealPlanData,
          plans: mealPlanData.plans.map((p) =>
            p.id === planId
              ? {
                  ...p,
                  ...(updates.meal_type ? { meal_type: updates.meal_type as MealPlan["meal_type"] } : {}),
                  ...(updates.recipe_id !== undefined ? { recipe_id: updates.recipe_id } : {}),
                  ...(updates.servings !== undefined ? { servings: updates.servings } : {}),
                  ...(nextRecipe ? { recipe: nextRecipe } : {}),
                }
              : p
          ),
        },
        false
      );
    }
    const { error: updateError } = await supabase
      .from("meal_plans")
      .update(updates)
      .eq("id", planId);
    if (updateError) {
      setError(updateError.message);
      await mutateMealPlans();
      return;
    }
    void mutateMealPlans();
  }

  async function handleCalendarRemove(planId: string) {
    // Optimistic update: remove from cache immediately
    const optimistic = mealPlanData
      ? { ...mealPlanData, plans: mealPlanData.plans.filter((p) => p.id !== planId) }
      : undefined;
    mutateMealPlans(optimistic, false);

    try {
      const res = await fetch("/api/meal-plan/remove", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan_id: planId }),
      });
      if (!res.ok) throw new Error("Delete failed");
    } catch (err) {
      console.error("Remove meal plan error:", err);
      await mutateMealPlans(); // revert by refetching
    }
  }

  // ─── Loading ──────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-40 skeleton-warm" style={{ borderRadius: 8 }} />
          <div className="h-24 skeleton-warm" style={{ borderRadius: 16 }} />
          <div className="h-64 skeleton-warm" style={{ borderRadius: 16 }} />
        </div>
      </div>
    );
  }

  // ─── Step 1: Select meals ─────────────────────────────────────────────────────
  if (step === 1) {
    return (
      <ChooseMealsScreen
        mode="build"
        recipes={recipes}
        selectedIds={selectedIds}
        onToggle={handleToggleRecipe}
        onViewMeals={() => setStep(2)}
        planningWeek={planningWeek}
        onBack={() => setStep(3)}
      />
    );
  }

  // ─── Step 2: Review selection ─────────────────────────────────────────────────
  if (step === 2) {
    return (
      <ReviewMealsScreen
        selectedRecipes={selectedRecipes}
        onRemove={(id) =>
          setSelectedIds((prev) => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          })
        }
        onBack={() => setStep(1)}
        onBuild={handleBuildSchedule}
      />
    );
  }

  // ─── Assign days ─────────────────────────────────────────────────────────────
  if (step === "assign") {
    return (
      <AssignDaysScreen
        selectedRecipes={selectedRecipes}
        planningWeek={planningWeek}
        existingMealPlans={mealPlans}
        onBack={() => setStep(2)}
        onDone={handleAssignDone}
        onRemoveMeal={handleCalendarRemove}
        defaultServings={householdSize}
      />
    );
  }

  // ─── Step 3: Schedule (default) ───────────────────────────────────────────────
  return (
    <KitchenSurface>
      <PageHeader title="Meal plan" subtitle="your week, sorted" avatar />
      {error && (
        <div className="bg-red-50 text-red-600 px-4 py-2 text-sm">{error}</div>
      )}
      <ScheduleScreen
        mealPlans={mealPlans}
        householdPlans={householdPlans}
        selectedPool={selectedRecipes}
        allRecipes={recipes}
        currentWeekPickIds={currentWeekPickIds}
        onAddMeal={handleCalendarAdd}
        onRemoveMeal={handleCalendarRemove}
        onEditMeal={handleEditMealSave}
        onPlanThisWeek={handlePlanThisWeek}
        calendarWeek={calendarWeek}
        onCalendarWeekChange={setCalendarWeek}
      />
    </KitchenSurface>
  );
}
