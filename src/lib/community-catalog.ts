import { createAdminClient } from "@/lib/supabase/admin";

// Shared, short-TTL in-memory cache of the community recipe catalog used by
// /api/recipes/discover and /api/recipes/trending.
//
// Without this cache, EVERY load of /kitchen, /discover, or /meal-plan scanned
// up to 2,000 full recipe rows (including ingredients JSONB) + every row in
// recipe_star_ratings and ran ~150 keyword substring checks per recipe in JS.
// Pre-computing normalized groups, ratings, dietary booleans, and 5-axis taste
// weight vectors once per TTL turns per-request work into ~5 multiplications
// per item and eliminates repeated 2,000-row Supabase egress.

const CATALOG_TTL_MS = 120_000; // 2 minutes

const SWEET_KW = ["sweet", "dessert", "honey", "sugar", "chocolate", "caramel", "vanilla", "maple", "fruit", "berry", "cake", "cookie", "pie", "custard", "syrup"];
const SAVORY_KW = ["umami", "savory", "soy", "miso", "mushroom", "broth", "meaty", "bacon", "anchovy", "parmesan", "dashi", "fish sauce", "worcestershire", "steak", "roast"];
const RICHNESS_KW = ["creamy", "cheese", "butter", "cream", "rich", "indulgent", "heavy", "coconut milk", "alfredo", "béchamel", "gratin", "fondue", "mac and cheese", "risotto"];
const TANGY_KW = ["tangy", "citrus", "lemon", "lime", "vinegar", "sour", "pickled", "fermented", "yogurt", "kimchi", "sauerkraut", "ceviche", "tamarind", "sumac"];
const SPICY_KW = ["spicy", "chili", "chilli", "hot", "pepper", "jalapeño", "habanero", "sriracha", "gochujang", "harissa", "cayenne", "sichuan", "szechuan", "wasabi", "chipotle"];

const MEAT_KW = ["beef", "steak", "veal", "lamb", "mutton", "goat", "pork", "ham", "bacon", "pancetta", "prosciutto", "sausage", "chorizo", "salami", "pepperoni", "chicken", "turkey", "duck", "venison", "meat"];
const SEAFOOD_KW = ["fish", "salmon", "tuna", "cod", "halibut", "trout", "shrimp", "prawn", "lobster", "crab", "scallop", "oyster", "clam", "mussel", "octopus", "squid", "calamari", "anchovy", "sardine"];
const DAIRY_KW = ["milk", "cheese", "butter", "cream", "yogurt", "yoghurt", "ghee", "parmesan", "mozzarella", "ricotta", "custard"];
const EGG_KW = ["egg", "eggs"];
const GLUTEN_KW = ["flour", "bread", "pasta", "noodle", "wheat", "barley", "couscous", "breadcrumb", "tortilla", "cracker", "soy sauce", "panko"];
const HIGH_CARB_KW = ["pasta", "noodle", "rice", "bread", "potato", "sugar", "flour", "tortilla", "couscous", "oats", "quinoa", "bun"];
const COMFORT_KW = ["pasta", "cheese", "stew", "casserole", "mac and cheese", "soup", "pie", "roast", "mashed", "gratin", "lasagna", "risotto"];
const DESSERT_KW = ["dessert", "cake", "cookie", "sweet", "chocolate", "pie", "ice cream", "brownie"];

function countHits(text: string, keywords: string[]): number {
  let hits = 0;
  for (let i = 0; i < keywords.length; i++) {
    if (text.includes(keywords[i])) hits++;
  }
  return hits;
}

function hasAny(text: string, keywords: string[]): boolean {
  for (let i = 0; i < keywords.length; i++) {
    if (text.includes(keywords[i])) return true;
  }
  return false;
}

export function isUsableImage(url: string | null): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  if (lower.includes("cdninstagram")) return false;
  if (lower.includes("scontent")) return false;
  if (lower.includes("tiktokcdn")) return false;
  return true;
}

export type DietaryKey = "vegetarian" | "vegan" | "gluten_free" | "dairy_free" | "low_carb";

export interface TasteScores {
  sweet: number;
  savory: number;
  richness: number;
  tangy: number;
  spicy: number;
}

export interface CachedCommunityRecipe {
  normalizedTitle: string;
  recipeId: string;
  title: string;
  titleLower: string;
  description: string | null;
  image_url: string;
  tags: string[];
  tagsLower: string[];
  meal_type: string;
  servings: number | null;
  prep_time_minutes: number | null;
  cook_time_minutes: number | null;
  source_url: string | null;
  totalTime: number;
  saveCount: number;
  userCount: number;
  searchTextLower: string;
  rating: { average: number; count: number };
  // Pre-computed normalized taste weights (sum to 1 when hasTaste is true)
  hasTaste: boolean;
  wSweet: number;
  wSavory: number;
  wRichness: number;
  wTangy: number;
  wSpicy: number;
  // Pre-computed dietary & category booleans
  dietary: Record<DietaryKey, boolean>;
  isComfort: boolean;
  isDessert: boolean;
}

export function scoreCachedTaste(item: CachedCommunityRecipe, userScores: TasteScores): number {
  if (!item.hasTaste) return 50;
  const raw =
    item.wSweet * userScores.sweet +
    item.wSavory * userScores.savory +
    item.wRichness * userScores.richness +
    item.wTangy * userScores.tangy +
    item.wSpicy * userScores.spicy;
  return Math.round(raw);
}

let cachedCatalog: CachedCommunityRecipe[] | null = null;
let cachedAt = 0;
let inflight: Promise<CachedCommunityRecipe[]> | null = null;

async function buildCommunityCatalog(): Promise<CachedCommunityRecipe[]> {
  const admin = createAdminClient();
  const [recipesRes, ratingsRes] = await Promise.all([
    admin
      .from("recipes")
      .select("id, title, description, image_url, tags, meal_type, servings, prep_time_minutes, cook_time_minutes, source_url, user_id, created_at, ingredients")
      .order("created_at", { ascending: false })
      .limit(2000),
    admin.from("recipe_star_ratings").select("recipe_id, rating").limit(10000),
  ]);

  const recipes = recipesRes.data ?? [];
  if (recipes.length === 0) return [];

  const ratingMap = new Map<string, { sum: number; count: number }>();
  for (const row of (ratingsRes.data ?? []) as { recipe_id: string; rating: number }[]) {
    const cur = ratingMap.get(row.recipe_id) ?? { sum: 0, count: 0 };
    cur.sum += row.rating;
    cur.count += 1;
    ratingMap.set(row.recipe_id, cur);
  }

  const titleMap = new Map<
    string,
    {
      normalizedTitle: string;
      title: string;
      description: string | null;
      image_url: string | null;
      tags: string[];
      meal_type: string;
      servings: number | null;
      prep_time_minutes: number | null;
      cook_time_minutes: number | null;
      source_url: string | null;
      saveCount: number;
      users: Set<string>;
      recipeId: string;
      searchTextParts: string[];
    }
  >();

  for (const recipe of recipes) {
    if (!recipe.title) continue;
    const normalizedTitle = recipe.title.toLowerCase().trim().replace(/[^\w\s]/g, "");
    if (!normalizedTitle) continue;

    const textParts: string[] = [recipe.title, recipe.description || "", ...((recipe.tags as string[]) || [])];
    if (recipe.ingredients && Array.isArray(recipe.ingredients)) {
      for (const ing of recipe.ingredients as (string | { name: string })[]) {
        if (typeof ing === "string") textParts.push(ing);
        else if (ing && typeof ing === "object" && "name" in ing && ing.name) textParts.push(ing.name);
      }
    }
    const piece = textParts.join(" ");

    const existing = titleMap.get(normalizedTitle);
    if (existing) {
      existing.users.add(recipe.user_id);
      existing.saveCount++;
      if (!existing.image_url && recipe.image_url) {
        existing.image_url = recipe.image_url;
        existing.recipeId = recipe.id;
      }
      existing.searchTextParts.push(piece);
    } else {
      titleMap.set(normalizedTitle, {
        normalizedTitle,
        title: recipe.title,
        description: recipe.description ?? null,
        image_url: recipe.image_url ?? null,
        tags: (recipe.tags as string[]) || [],
        meal_type: recipe.meal_type || "",
        servings: recipe.servings ?? null,
        prep_time_minutes: recipe.prep_time_minutes ?? null,
        cook_time_minutes: recipe.cook_time_minutes ?? null,
        source_url: recipe.source_url ?? null,
        saveCount: 1,
        users: new Set([recipe.user_id]),
        recipeId: recipe.id,
        searchTextParts: [piece],
      });
    }
  }

  const out: CachedCommunityRecipe[] = [];
  for (const r of titleMap.values()) {
    if (r.users.size < 1 || !isUsableImage(r.image_url) || !r.image_url) continue;

    const searchTextLower = r.searchTextParts.join(" ").toLowerCase();
    const tagsLower = r.tags.map((t) => t.toLowerCase().trim()).filter(Boolean);
    const tagText = tagsLower.join(" ");

    const hSweet = countHits(searchTextLower, SWEET_KW);
    const hSavory = countHits(searchTextLower, SAVORY_KW);
    const hRichness = countHits(searchTextLower, RICHNESS_KW);
    const hTangy = countHits(searchTextLower, TANGY_KW);
    const hSpicy = countHits(searchTextLower, SPICY_KW);
    const totalHits = hSweet + hSavory + hRichness + hTangy + hSpicy;

    const hasMeat = hasAny(searchTextLower, MEAT_KW);
    const hasSeafood = hasAny(searchTextLower, SEAFOOD_KW);
    const hasDairy = hasAny(searchTextLower, DAIRY_KW);
    const hasEgg = hasAny(searchTextLower, EGG_KW);

    const isVegetarian = tagText.includes("vegetarian") || tagText.includes("vegan") || (!hasMeat && !hasSeafood);
    const isVegan = tagText.includes("vegan") || (!hasMeat && !hasSeafood && !hasDairy && !hasEgg);
    const isGlutenFree = tagText.includes("gluten") || !hasAny(searchTextLower, GLUTEN_KW);
    const isDairyFree = tagText.includes("dairy free") || tagText.includes("dairy-free") || !hasDairy;
    const isLowCarb =
      tagText.includes("low carb") ||
      tagText.includes("low-carb") ||
      tagText.includes("keto") ||
      !hasAny(searchTextLower, HIGH_CARB_KW);

    const ragg = ratingMap.get(r.recipeId);
    const rating = ragg
      ? { average: Math.round((ragg.sum / ragg.count) * 10) / 10, count: ragg.count }
      : { average: 0, count: 0 };

    out.push({
      normalizedTitle: r.normalizedTitle,
      recipeId: r.recipeId,
      title: r.title,
      titleLower: r.title.toLowerCase(),
      description: r.description,
      image_url: r.image_url,
      tags: r.tags,
      tagsLower,
      meal_type: r.meal_type,
      servings: r.servings,
      prep_time_minutes: r.prep_time_minutes,
      cook_time_minutes: r.cook_time_minutes,
      source_url: r.source_url,
      totalTime: (r.prep_time_minutes ?? 0) + (r.cook_time_minutes ?? 0),
      saveCount: r.saveCount,
      userCount: r.users.size,
      searchTextLower,
      rating,
      hasTaste: totalHits > 0,
      wSweet: totalHits > 0 ? hSweet / totalHits : 0,
      wSavory: totalHits > 0 ? hSavory / totalHits : 0,
      wRichness: totalHits > 0 ? hRichness / totalHits : 0,
      wTangy: totalHits > 0 ? hTangy / totalHits : 0,
      wSpicy: totalHits > 0 ? hSpicy / totalHits : 0,
      dietary: {
        vegetarian: isVegetarian,
        vegan: isVegan,
        gluten_free: isGlutenFree,
        dairy_free: isDairyFree,
        low_carb: isLowCarb,
      },
      isComfort: hasAny(searchTextLower, COMFORT_KW),
      isDessert: hasAny(searchTextLower, DESSERT_KW),
    });
  }

  return out;
}

export async function getCommunityCatalog(): Promise<CachedCommunityRecipe[]> {
  const now = Date.now();
  if (cachedCatalog && now - cachedAt < CATALOG_TTL_MS) {
    return cachedCatalog;
  }
  if (!inflight) {
    inflight = buildCommunityCatalog()
      .then((items) => {
        cachedCatalog = items;
        cachedAt = Date.now();
        return items;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}
