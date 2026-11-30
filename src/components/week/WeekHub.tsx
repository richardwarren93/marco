"use client";

import { useEffect, useState, useMemo, Suspense } from "react";
import dynamic from "next/dynamic";
import { useSearchParams, useRouter } from "next/navigation";
import { motion } from "motion/react";
import { createClient } from "@/lib/supabase/client";
import { useRecipes, useMealPlans, useHouseholdSize } from "@/lib/hooks/use-data";
import ScheduleScreen from "@/components/meal-plan/ScheduleScreen";
import type { DayAssignment } from "@/components/meal-plan/AssignDaysScreen";
import PageHeader from "@/components/layout/PageHeader";
import KitchenSurface from "@/components/layout/KitchenSurface";
import type { MealPlan, Recipe } from "@/types";
import { useToast } from "@/components/ui/Toast";
import { PRESS, SPRING_STICKER } from "@/lib/motion";
import { BUTTER, DISPLAY, INK, LIME, MONO, PAPER, TOMATO } from "@/lib/theme";

const ChooseMealsScreen = dynamic(() => import("@/components/meal-plan/ChooseMealsScreen"), { ssr: false });
const ReviewMealsScreen = dynamic(() => import("@/components/meal-plan/ReviewMealsScreen"), { ssr: false });
const AssignDaysScreen = dynamic(() => import("@/components/meal-plan/AssignDaysScreen"), { ssr: false });
const GroceryList = dynamic(() => import("@/components/grocery/GroceryList"), { ssr: false });

const DISP = DISPLAY;
const SANS = "system-ui, -apple-system, sans-serif";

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

export default function WeekHub({ initialView = "plan" }: { initialView?: "plan" | "groceries" }) {
  return (
    <Suspense>
      <WeekHubInner initialView={initialView} />
    </Suspense>
  );
}

function WeekHubInner({ initialView }: { initialView: "plan" | "groceries" }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { showToast } = useToast();

  const viewParam = searchParams.get("view");
  const [view, setView] = useState<"plan" | "groceries">(
    viewParam === "groceries" ? "groceries" : viewParam === "plan" ? "plan" : initialView
  );

  // Build wizard step (default 3 = schedule)
  const [step, setStep] = useState<1 | 2 | "assign" | 3>(() => {
    return searchParams.get("step") === "build" ? 1 : 3;
  });

  const [calendarWeek, setCalendarWeek] = useState<Date>(() => {
    const dateParam = searchParams.get("date");
    if (dateParam) {
      const d = new Date(dateParam + "T12:00:00");
      if (!isNaN(d.getTime())) return getMonday(d);
    }
    return getMonday(new Date());
  });

  const [planningWeek, setPlanningWeek] = useState<string>(() => formatDateKey(getMonday(new Date())));
  const [weekPicks] = useState<Record<string, string[]>>({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [autoFilling, setAutoFilling] = useState(false);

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

  const { data: householdSize = 2 } = useHouseholdSize();
  const { data: recipesData = [], isLoading: recipesLoading } = useRecipes();
  const recipes: Recipe[] = recipesData;
  const {
    data: mealPlanData,
    isLoading: plansLoading,
    mutate: mutateMealPlans,
  } = useMealPlans(dateRange.startStr, dateRange.endStr);

  const mealPlans: MealPlan[] = useMemo(() => mealPlanData?.plans ?? [], [mealPlanData?.plans]);
  const householdPlans: MealPlan[] = useMemo(() => mealPlanData?.householdPlans ?? [], [mealPlanData?.householdPlans]);
  const loading = view === "plan" && (recipesLoading || plansLoading);
  const [error, setError] = useState("");

  // Compute current visible week's savings ROI
  const weekStats = useMemo(() => {
    const start = getMonday(calendarWeek);
    const dates = new Set(
      Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start);
        d.setDate(d.getDate() + i);
        return formatDateKey(d);
      })
    );
    const combined = [...mealPlans, ...householdPlans].filter((p) => dates.has(p.planned_date));
    const count = combined.length;
    const scale = householdSize <= 1 ? 1 : householdSize === 2 ? 1.75 : 2.35;
    const homePerMeal = Math.round(7.5 * scale);
    const takeoutPerMeal = Math.round(25 * scale);
    const savedPerMeal = Math.max(12, takeoutPerMeal - homePerMeal);
    return {
      count,
      homeTotal: count * homePerMeal,
      takeoutTotal: count * takeoutPerMeal,
      savedTotal: count * savedPerMeal,
      savedPerMeal,
      dates: [...dates],
      plannedDates: new Set(combined.map((p) => p.planned_date)),
    };
  }, [calendarWeek, mealPlans, householdPlans, householdSize]);

  // Scroll to ?date= param
  const scrollTargetDate = searchParams.get("date");
  useEffect(() => {
    if (!scrollTargetDate || loading || view !== "plan") return;
    const rafId = requestAnimationFrame(() => {
      document.getElementById(`day-${scrollTargetDate}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => cancelAnimationFrame(rafId);
  }, [loading, scrollTargetDate, view]);

  const supabase = createClient();
  const currentWeekPickIds: string[] = weekPicks[formatDateKey(calendarWeek)] || [];
  const selectedRecipes = recipes.filter((r) => selectedIds.has(r.id));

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
    if (preSelectedRecipeId) existing.add(preSelectedRecipeId);
    setSelectedIds(existing);
    setStep(1);
  }

  async function handleAutoFillWeek() {
    if (autoFilling || recipes.length === 0) {
      if (recipes.length === 0) router.push("/recipes?view=explore");
      return;
    }
    setAutoFilling(true);
    try {
      const todayKey = formatDateKey(new Date());
      const openDays = weekStats.dates.filter((d) => d >= todayKey && !weekStats.plannedDates.has(d));
      const targetDays = (openDays.length > 0 ? openDays : weekStats.dates.filter((d) => !weekStats.plannedDates.has(d))).slice(0, 4);
      if (targetDays.length === 0) {
        showToast("Your week is already full!", { variant: "success" });
        return;
      }
      const shuffled = [...recipes].sort(() => Math.random() - 0.5);
      await Promise.all(
        targetDays.map((date, idx) => {
          const r = shuffled[idx % shuffled.length];
          return fetch("/api/meal-plan/add", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              recipe_id: r.id,
              dates: [date],
              meal_type: "dinner",
              servings: householdSize,
            }),
          });
        })
      );
      await mutateMealPlans();
      const addedSavings = targetDays.length * weekStats.savedPerMeal;
      showToast(`⚡ ${targetDays.length} dinners planned — saves ~$${addedSavings} vs takeout!`, {
        action: {
          label: "View groceries",
          onClick: () => setView("groceries"),
        },
      });
    } finally {
      setAutoFilling(false);
    }
  }

  async function handleAssignDone(assignments: DayAssignment[]) {
    await Promise.all(
      assignments.flatMap((a) =>
        a.mealTypes.map((mt) => handleCalendarAdd(a.recipeId, a.dates, mt, a.servings, true))
      )
    );
    await mutateMealPlans();
    const totalSlots = assignments.reduce((sum, a) => sum + a.dates.length * a.mealTypes.length, 0);
    setSelectedIds(new Set());
    setStep(3);
    setTimeout(() => {
      showToast(`🎉 ${totalSlots} meal${totalSlots !== 1 ? "s" : ""} scheduled for this week!`, {
        action: {
          label: "View groceries",
          onClick: () => setView("groceries"),
        },
      });
    }, 350);
  }

  async function handleCalendarAdd(
    recipeId: string,
    dates: string[],
    mealType: string,
    servings?: number,
    skipRevalidate = false,
  ) {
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
    if (data?.awarded && data?.tomatoesEarned > 0) {
      showToast(`🍅 +${data.tomatoesEarned}`, { variant: "success" });
      window.dispatchEvent(new CustomEvent("tomatoes:earned", { detail: { balance: data.tomatoBalance } }));
    }
  }

  async function handleEditMealSave(
    planId: string,
    updates: { meal_type?: string; recipe_id?: string; servings?: number }
  ) {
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
    const { error: updateError } = await supabase.from("meal_plans").update(updates).eq("id", planId);
    if (updateError) {
      setError(updateError.message);
      await mutateMealPlans();
      return;
    }
    void mutateMealPlans();
  }

  async function handleCalendarRemove(planId: string) {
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
    } catch {
      await mutateMealPlans();
    }
  }

  // Wizard screens (Step 1, 2, Assign)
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
        onBuild={() => setStep("assign")}
      />
    );
  }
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

  return (
    <KitchenSurface>
      <PageHeader
        title="This Week"
        subtitle={view === "plan" ? "plan once, save all week" : "your auto-built list"}
        avatar
      />

      {/* ── Segmented Toggle: Plan | Groceries ─────────────────────────── */}
      <div className="mx-auto max-w-lg px-4 pt-1 pb-2.5">
        <div
          className="grid grid-cols-2 p-1"
          style={{
            background: PAPER,
            border: `2px solid ${INK}`,
            borderRadius: 15,
            boxShadow: `2.5px 3px 0 ${INK}`,
          }}
        >
          {(
            [
              { id: "plan", label: "Meal Plan", icon: "📅" },
              { id: "groceries", label: "Groceries", icon: "🛍️" },
            ] as const
          ).map((seg) => {
            const active = view === seg.id;
            return (
              <button
                key={seg.id}
                type="button"
                data-guide={seg.id === "groceries" ? "tab-groceries" : undefined}
                onClick={() => setView(seg.id)}
                className="relative flex items-center justify-center gap-1.5"
                style={{
                  minHeight: 38,
                  borderRadius: 11,
                  background: "transparent",
                  border: "none",
                  fontFamily: DISP,
                  fontWeight: 700,
                  fontSize: 14,
                  color: INK,
                }}
              >
                {active && (
                  <motion.span
                    layoutId="week-segment-pill"
                    transition={SPRING_STICKER}
                    aria-hidden
                    style={{
                      position: "absolute",
                      inset: 0,
                      background: LIME,
                      border: `1.5px solid ${INK}`,
                      borderRadius: 11,
                      boxShadow: `1.5px 1.5px 0 ${INK}`,
                    }}
                  />
                )}
                <span className="relative flex items-center gap-1.5">
                  <span aria-hidden>{seg.icon}</span>
                  <span>{seg.label}</span>
                  {seg.id === "plan" && weekStats.count > 0 && (
                    <span
                      style={{
                        fontFamily: MONO,
                        fontSize: 10,
                        fontWeight: 700,
                        background: active ? INK : "rgba(23,20,16,0.1)",
                        color: active ? PAPER : INK,
                        padding: "1px 6px",
                        borderRadius: 99,
                      }}
                    >
                      {weekStats.count}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {/* ── Weekly Savings ROI Strip ─────────────────────────────────── */}
        <div
          className="mt-2.5 flex items-center justify-between gap-2.5"
          style={{
            background: "linear-gradient(145deg, #211B16 0%, #15120F 100%)",
            color: PAPER,
            border: `2px solid ${INK}`,
            borderRadius: 16,
            padding: "10px 13px",
            boxShadow: `3px 3.5px 0 rgba(23,20,16,0.24)`,
          }}
        >
          <div className="min-w-0 flex-1">
            <div style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.12em", color: BUTTER, fontWeight: 700 }}>
              {weekStats.count > 0 ? "THIS WEEK'S SAVINGS ROI" : "COOK MORE · SAVE MORE"}
            </div>
            {weekStats.count > 0 ? (
              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                <span style={{ fontFamily: DISP, fontWeight: 700, fontSize: 17, color: LIME }}>
                  Save ~${weekStats.savedTotal}
                </span>
                <span style={{ fontFamily: SANS, fontSize: 11.5, color: "rgba(251,247,238,0.72)" }}>
                  ~${weekStats.homeTotal} home vs ~${weekStats.takeoutTotal} takeout
                </span>
              </div>
            ) : (
              <div style={{ fontFamily: SANS, fontSize: 12.5, color: "rgba(251,247,238,0.84)", marginTop: 2 }}>
                Plan 4 dinners to keep <strong style={{ color: LIME }}>~${weekStats.savedPerMeal * 4}</strong> out of DoorDash
              </div>
            )}
          </div>

          {weekStats.count < 4 && view === "plan" && (
            <motion.button
              type="button"
              disabled={autoFilling}
              whileTap={PRESS}
              transition={SPRING_STICKER}
              onClick={() => void handleAutoFillWeek()}
              className="flex-shrink-0"
              style={{
                background: TOMATO,
                color: PAPER,
                fontFamily: DISP,
                fontWeight: 700,
                fontSize: 12.5,
                padding: "7px 11px",
                borderRadius: 11,
                border: `1.5px solid rgba(251,247,238,0.28)`,
                whiteSpace: "nowrap",
              }}
            >
              {autoFilling ? "Filling…" : "⚡ Auto-fill"}
            </motion.button>
          )}
        </div>
      </div>

      {error && (
        <div className="mx-auto max-w-lg px-4 mb-2">
          <div className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>
        </div>
      )}

      {view === "groceries" ? (
        <GroceryList />
      ) : loading ? (
        <div className="max-w-lg mx-auto px-4 py-4">
          <div className="animate-pulse space-y-3">
            <div className="h-20 skeleton-warm rounded-2xl" />
            <div className="h-56 skeleton-warm rounded-2xl" />
          </div>
        </div>
      ) : (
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
      )}
    </KitchenSurface>
  );
}
