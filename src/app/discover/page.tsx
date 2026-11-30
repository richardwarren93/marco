"use client";

/* Discover — community recipes: search, recommended, trending, categories.
 *
 * This surface only existed as `/recipes?tab=discover`, reachable from a tab
 * bar nothing rendered any more, so it was effectively unreachable. It's a
 * route now, sitting in the Kitchen layer next to Recipes, Meal plan and
 * Groceries. */

import { useState, useMemo, Suspense } from "react";
import dynamic from "next/dynamic";
import { createClient } from "@/lib/supabase/client";
import { useRecipes } from "@/lib/hooks/use-data";
import PageHeader from "@/components/layout/PageHeader";
import KitchenSurface from "@/components/layout/KitchenSurface";

const DiscoverTab = dynamic(() => import("@/components/recipes/DiscoverTab"));
const AddMealSheet = dynamic(() => import("@/components/meal-plan/AddMealSheet"), { ssr: false });
const AddToCollectionModal = dynamic(() => import("@/components/collections/AddToCollectionModal"), { ssr: false });

function getMonday(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() + (day === 0 ? -6 : 1 - day));
  d.setHours(0, 0, 0, 0);
  return d;
}

export default function DiscoverPage() {
  return (
    <Suspense>
      <DiscoverInner />
    </Suspense>
  );
}

function DiscoverInner() {
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [addSheetRecipeId, setAddSheetRecipeId] = useState<string | null>(null);
  const [addSheetMealTypes, setAddSheetMealTypes] = useState<string[]>(["dinner"]);
  const [collectionRecipeId, setCollectionRecipeId] = useState<string | null>(null);
  // Only load the user's recipe library if the AddMealSheet is actually opened.
  const { data: recipes = [] } = useRecipes(undefined, addSheetOpen);

  const supabase = createClient();
  const today = useMemo(() => new Date().toISOString().split("T")[0], []);
  const weekStart = useMemo(() => getMonday(new Date()), []);

  async function handleAddToMealPlan(recipeId: string, dates: string[], mealType: string, servings?: number) {
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!userId || dates.length === 0) return;
    await supabase.from("meal_plans").insert(
      dates.map((date) => ({
        user_id: userId,
        recipe_id: recipeId,
        planned_date: date,
        meal_type: mealType,
        servings: servings ?? 1,
        notes: null,
      }))
    );
  }

  return (
    <KitchenSurface>
      <PageHeader title="Discover" subtitle="find your next cook" avatar />
      <DiscoverTab
        onAddToMealPlan={(id) => {
          const recipe = recipes.find((r) => r.id === id);
          setAddSheetRecipeId(id);
          setAddSheetMealTypes(recipe?.meal_type ? [recipe.meal_type] : ["dinner"]);
          setAddSheetOpen(true);
        }}
        onAddToCollection={(id) => setCollectionRecipeId(id)}
      />

      {addSheetOpen && (
        <AddMealSheet
          isOpen={addSheetOpen}
          defaultDate={today}
          defaultRecipeId={addSheetRecipeId ?? undefined}
          defaultMealTypes={addSheetMealTypes}
          weekStart={weekStart}
          allRecipes={recipes}
          onClose={() => { setAddSheetOpen(false); setAddSheetRecipeId(null); }}
          onAdd={handleAddToMealPlan}
        />
      )}

      {collectionRecipeId && (
        <AddToCollectionModal
          recipeId={collectionRecipeId}
          isOpen={true}
          onClose={() => setCollectionRecipeId(null)}
        />
      )}
    </KitchenSurface>
  );
}
