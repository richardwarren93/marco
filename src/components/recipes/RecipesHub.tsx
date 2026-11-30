"use client";

import { useState, useCallback, useMemo, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import dynamic from "next/dynamic";
import { createClient } from "@/lib/supabase/client";
import { useRecipes, useCollections } from "@/lib/hooks/use-data";
import RecipeBrowser from "@/components/recipes/RecipeBrowser";
import PageHeader from "@/components/layout/PageHeader";
import KitchenSurface from "@/components/layout/KitchenSurface";
import { SPRING_STICKER } from "@/lib/motion";
import { DISPLAY, INK, LIME, MONO, PAPER } from "@/lib/theme";

const DiscoverTab = dynamic(() => import("@/components/recipes/DiscoverTab"), { ssr: false });
const ImportRecipeSheet = dynamic(() => import("@/components/recipes/ImportRecipeSheet"), { ssr: false });
const AddMealSheet = dynamic(() => import("@/components/meal-plan/AddMealSheet"), { ssr: false });
const AddToCollectionModal = dynamic(() => import("@/components/collections/AddToCollectionModal"), { ssr: false });

const DISP = DISPLAY;

function getMonday(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() + (day === 0 ? -6 : 1 - day));
  d.setHours(0, 0, 0, 0);
  return d;
}

function formatDateKey(d: Date): string {
  return d.toISOString().split("T")[0];
}

const LEGACY_TABS: Record<string, string> = {
  "meal-plan": "/meal-plan",
  grocery: "/grocery",
  profile: "/profile",
};

export default function RecipesHub({ initialView = "saved" }: { initialView?: "saved" | "explore" }) {
  return (
    <Suspense>
      <RecipesHubInner initialView={initialView} />
    </Suspense>
  );
}

function RecipesHubInner({ initialView }: { initialView: "saved" | "explore" }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const tabParam = searchParams.get("tab");
  const viewParam = searchParams.get("view");
  const legacyTarget = tabParam ? LEGACY_TABS[tabParam] : undefined;

  useEffect(() => {
    if (legacyTarget) router.replace(legacyTarget);
  }, [legacyTarget, router]);

  const [view, setView] = useState<"saved" | "explore">(
    tabParam === "discover" || viewParam === "explore"
      ? "explore"
      : viewParam === "saved"
        ? "saved"
        : initialView
  );

  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [addSheetRecipeId, setAddSheetRecipeId] = useState<string | null>(null);
  const [addSheetMealTypes, setAddSheetMealTypes] = useState<string[]>(["dinner"]);
  const [collectionRecipeId, setCollectionRecipeId] = useState<string | null>(null);

  // Only load the full recipe library when viewing Saved OR when AddMealSheet opens
  const needLibrary = view === "saved" || addSheetOpen;
  const { data: recipes = [], isLoading: recipesLoading } = useRecipes(undefined, needLibrary);
  const { data: collectionsData, isLoading: collectionsLoading, mutate: mutateCollections } = useCollections(
    needLibrary ? undefined : { isPaused: () => true }
  );
  const collections = collectionsData?.collections ?? [];
  const loading = recipesLoading || collectionsLoading;
  const inCollectionIds = useMemo(() => new Set(collectionsData?.recipe_ids ?? []), [collectionsData?.recipe_ids]);

  const importParam = searchParams.get("import");
  const [importClosedFor, setImportClosedFor] = useState<string | null>(null);
  const showImport = Boolean(importParam) && importClosedFor !== importParam;

  const supabase = createClient();
  const today = useMemo(() => formatDateKey(new Date()), []);
  const weekStart = useMemo(() => getMonday(new Date()), []);

  const handleAddToMealPlan = useCallback(
    async (recipeId: string, dates: string[], mealType: string, servings?: number) => {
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
    },
    [supabase]
  );

  const openMealSheet = (id: string) => {
    const recipe = recipes.find((r) => r.id === id);
    setAddSheetRecipeId(id);
    setAddSheetMealTypes(recipe?.meal_type ? [recipe.meal_type] : ["dinner"]);
    setAddSheetOpen(true);
  };

  if (legacyTarget) return null;

  return (
    <KitchenSurface>
      <PageHeader
        title="Recipes"
        subtitle={view === "saved" ? "everything you've saved" : "taste twins & community"}
        avatar
      />

      {/* ── Segmented Toggle: Saved | Explore ─────────────────────────── */}
      <div className="mx-auto max-w-lg px-4 pt-1 pb-2">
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
              { id: "saved", label: "Saved", icon: "📖" },
              { id: "explore", label: "Explore", icon: "✨" },
            ] as const
          ).map((seg) => {
            const active = view === seg.id;
            return (
              <button
                key={seg.id}
                type="button"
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
                    layoutId="recipes-segment-pill"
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
                  {seg.id === "saved" && recipes.length > 0 && (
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
                      {recipes.length}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {view === "saved" ? (
        <RecipeBrowser
          mode="library"
          recipes={recipes}
          loading={loading}
          onAddToMealPlan={openMealSheet}
          onAddToCollection={(id) => setCollectionRecipeId(id)}
          inCollectionIds={inCollectionIds}
          onCollectionChanged={() => void mutateCollections()}
          collections={collections}
        />
      ) : (
        <DiscoverTab
          onAddToMealPlan={openMealSheet}
          onAddToCollection={(id) => setCollectionRecipeId(id)}
        />
      )}

      {addSheetOpen && (
        <AddMealSheet
          isOpen={addSheetOpen}
          defaultDate={today}
          defaultRecipeId={addSheetRecipeId ?? undefined}
          defaultMealTypes={addSheetMealTypes}
          weekStart={weekStart}
          allRecipes={recipes}
          onClose={() => {
            setAddSheetOpen(false);
            setAddSheetRecipeId(null);
          }}
          onAdd={handleAddToMealPlan}
        />
      )}

      {collectionRecipeId && (
        <AddToCollectionModal
          recipeId={collectionRecipeId}
          isOpen={true}
          onClose={() => { setCollectionRecipeId(null); void mutateCollections(); }}
        />
      )}

      {showImport && (
        <ImportRecipeSheet isOpen={true} onClose={() => setImportClosedFor(importParam)} />
      )}
    </KitchenSurface>
  );
}
