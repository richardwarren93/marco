"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import RecipeForm from "@/components/recipes/RecipeForm";
import ExtractBackButton from "@/components/recipes/ExtractBackButton";
import type { Ingredient } from "@/types";
import { DISPLAY, INK, INK_SOFT, PAPER, SURFACE_DOTS, TOMATO, TOMATO_DARK } from "@/lib/theme";

const SAFE_TOP = { ...SURFACE_DOTS, minHeight: "100dvh", paddingTop: "max(env(safe-area-inset-top, 0px), 12px)" } as const;

interface ExtractedRecipe {
  title?: string;
  description?: string;
  ingredients?: Ingredient[];
  steps?: string[];
  servings?: number | null;
  prep_time_minutes?: number | null;
  cook_time_minutes?: number | null;
  tags?: string[];
  meal_type?: "breakfast" | "lunch" | "dinner" | "snack";
  source_url?: string | null;
  source_platform?: "instagram" | "tiktok" | "youtube" | "other" | null;
  image_url?: string | null;
}

export default function NewRecipePage() {
  return (
    <Suspense>
      <NewRecipeInner />
    </Suspense>
  );
}

function NewRecipeInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const mode = searchParams.get("mode");
  const isExtracted = mode === "extracted";
  const isTextMode = mode === "text";
  const [extractedRecipe, setExtractedRecipe] = useState<ExtractedRecipe | null>(null);
  const [pastedText, setPastedText] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState("");
  // Tracks whether we've already determined what to render. Prevents a
  // permanent spinner if the user back-navigates here after the recipe has
  // been saved (sessionStorage was already consumed).
  const [hydrated, setHydrated] = useState(false);

  // Pick up the pre-extracted recipe that ImportRecipeSheet/BottomTabBar placed
  // in sessionStorage. Reading sessionStorage is idempotent and cheap; we don't
  // need a ref guard. The previous `didRestoreRef` guard caused a perma-spinner
  // on iOS bfcache restore — the ref persisted true while sessionStorage was
  // empty, so the effect short-circuited and never triggered the redirect.
  useEffect(() => {
    if (!isExtracted) {
      setHydrated(true);
      return;
    }

    let stored: string | null = null;
    try {
      stored = sessionStorage.getItem("importedRecipe");
      if (stored) sessionStorage.removeItem("importedRecipe");
    } catch {
      // sessionStorage unavailable
    }

    if (stored) {
      try {
        setExtractedRecipe(JSON.parse(stored));
        setHydrated(true);
        return;
      } catch {
        // Corrupted payload — fall through to redirect
      }
    }

    // No payload to restore — back-nav return after the recipe was already
    // saved. Bounce them to /recipes immediately. We use replace so this
    // dead URL doesn't accumulate in history.
    router.replace("/recipes");
    // Mark hydrated so the fallback UI renders if navigation is delayed
    // (e.g., bfcache, slow router) — gives the user a tap target instead
    // of a perma-spinner.
    setHydrated(true);
  }, [isExtracted, router]);

  // iOS Safari bfcache: when the user uses the back gesture, the page may be
  // restored from the back-forward cache without any React lifecycle running.
  // Detect that case and re-run the redirect / state check.
  useEffect(() => {
    function handlePageShow(e: PageTransitionEvent) {
      if (!e.persisted) return; // not a bfcache restore
      if (isExtracted && !extractedRecipe) {
        router.replace("/recipes");
      }
    }
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, [isExtracted, extractedRecipe, router]);

  async function handleTextExtract() {
    if (!pastedText.trim()) return;
    setExtracting(true);
    setExtractError("");
    try {
      const res = await fetch("/api/recipes/extract-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: pastedText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to extract recipe");
      try { sessionStorage.setItem("importedRecipe", JSON.stringify(data.recipe)); } catch {}
      router.push("/recipes/new?mode=extracted");
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : "Failed to extract recipe. Please try again.");
      setExtracting(false);
    }
  }

  // Text paste mode — show text input inline
  if (isTextMode && !extractedRecipe) {
    return (
      <div className="max-w-2xl mx-auto px-4 pb-6" style={SAFE_TOP}>
        <ExtractBackButton />
        <h1 className="mb-1" style={{ color: INK, fontFamily: DISPLAY, fontWeight: 700, fontSize: 22, letterSpacing: "-0.02em" }}>Paste a recipe</h1>
        <p className="text-sm mb-5" style={{ color: INK_SOFT }}>Paste any recipe text and we&apos;ll extract it automatically.</p>
        <textarea
          value={pastedText}
          onChange={(e) => setPastedText(e.target.value)}
          placeholder="Paste recipe text here…"
          rows={10}
          className="w-full p-4 text-sm resize-none outline-none"
          style={{ background: PAPER, color: INK, border: `2.5px solid ${INK}`, borderRadius: 14, boxShadow: `3px 4px 0 ${INK}` }}
        />
        {extractError && <p className="text-sm mt-2 font-semibold" style={{ color: TOMATO_DARK }}>{extractError}</p>}
        <button
          onClick={handleTextExtract}
          disabled={extracting || !pastedText.trim()}
          className="mt-4 w-full py-3 text-sm active:scale-[0.98] transition-transform disabled:opacity-50"
          style={{ background: TOMATO, color: PAPER, fontFamily: DISPLAY, fontWeight: 700, border: `2.5px solid ${INK}`, borderRadius: 14, boxShadow: `4px 4px 0 ${INK}` }}
        >
          {extracting ? "Extracting…" : "Extract Recipe"}
        </button>
      </div>
    );
  }

  // Arrived via photo flow — show spinner while sessionStorage hydrates.
  // Once hydration has run and we still have no recipe, the redirect to
  // /recipes is already in flight; render an actionable fallback instead of
  // a bare spinner so the user always has a way out.
  if (isExtracted && !extractedRecipe) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-6" style={{ ...SURFACE_DOTS, minHeight: "100dvh" }}>
        <div className="flex flex-col items-center gap-4 py-16" style={{ color: INK_SOFT }}>
          {!hydrated ? (
            <>
              <div className="w-10 h-10 rounded-full animate-spin" style={{ border: `2.5px solid ${INK}`, borderTopColor: "transparent" }} />
              <p className="text-sm">Loading your recipe…</p>
            </>
          ) : (
            <>
              <p className="text-sm">Recipe was already saved.</p>
              <button
                onClick={() => router.replace("/recipes")}
                className="px-5 py-2.5 rounded-full text-sm font-semibold text-white transition-all active:scale-95"
                style={{ background: TOMATO }}
              >
                Back to recipes
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 pb-6 overflow-x-clip" style={SAFE_TOP}>
      {extractedRecipe ? (
        <RecipeForm
          recipe={{
            id: "",
            user_id: "",
            title: extractedRecipe.title || "",
            description: extractedRecipe.description || null,
            ingredients: extractedRecipe.ingredients || [],
            steps: extractedRecipe.steps || [],
            servings: extractedRecipe.servings || null,
            prep_time_minutes: extractedRecipe.prep_time_minutes || null,
            cook_time_minutes: extractedRecipe.cook_time_minutes || null,
            tags: extractedRecipe.tags || [],
            meal_type: extractedRecipe.meal_type || "dinner",
            source_url: extractedRecipe.source_url || null,
            source_platform: extractedRecipe.source_platform || null,
            image_url: extractedRecipe.image_url || null,
            notes: null,
            created_at: "",
            updated_at: "",
          }}
          onCancel={() => setExtractedRecipe(null)}
        />
      ) : (
        <RecipeForm />
      )}
    </div>
  );
}
