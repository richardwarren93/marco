// Shared types, curated public rooms, and message payload helpers for Marco Cooking Rooms.

export type RoomMessageKind = "text" | "recipe" | "cook" | "duel" | "system";

export interface RoomReplyRef {
  id: string;
  authorName: string;
  preview: string;
}

export interface RoomRecipeCard {
  id: string;
  title: string;
  image_url: string | null;
  cuisine?: string | null;
  total_time_minutes?: number | null;
  servings?: number | null;
  source_url?: string | null;
  ingredients?: Array<{ name: string; amount?: string; unit?: string }>;
  steps?: string[];
}

export interface RoomDuelCard {
  token: string;
  creatorName: string;
  title?: string;
}

export interface PinnedTableDish {
  id: string;
  userId: string;
  userName: string;
  title: string;
  recipeId?: string | null;
  imageUrl?: string | null;
  pinnedAt: string;
}

export interface RoomMessage {
  id: string;
  roomId: string;
  kind: RoomMessageKind;
  userId: string | null;
  authorName: string;
  authorAvatar: string;
  text: string;
  photoUrl: string | null;
  replyTo: RoomReplyRef | null;
  recipe: RoomRecipeCard | null;
  duel: RoomDuelCard | null;
  /** Map of emoji -> array of userIds who reacted */
  reactions: Record<string, string[]>;
  createdAt: string;
}

export interface RoomMember {
  id: string;
  name: string;
  avatar: string;
  role: string;
  isYou: boolean;
}

export interface CookingRoomSummary {
  id: string;
  name: string;
  emoji: string;
  description: string;
  tags: string[];
  coverImage: string;
  isPublic: boolean;
  isCurated: boolean;
  inviteCode: string;
  memberCount: number;
  isMember: boolean;
  pinnedTopic: string | null;
  pinnedDishes: PinnedTableDish[];
  lastMessage: {
    authorName: string;
    preview: string;
    createdAt: string;
  } | null;
  createdAt: string;
}

export interface RoomMetaPayload {
  isPublic: boolean;
  isCurated?: boolean;
  slug?: string;
  description: string;
  tags: string[];
  coverImage: string;
  pinnedTopic: string | null;
  pinnedDishes: PinnedTableDish[];
}

export const ROOM_PAYLOAD_PREFIX = "__room_v1__:";

export interface EncodedRoomMessagePayload {
  kind: RoomMessageKind;
  text: string;
  replyTo?: RoomReplyRef | null;
  recipe?: RoomRecipeCard | null;
  duel?: RoomDuelCard | null;
  reactions?: Record<string, string[]>;
}

export function encodeRoomPayload(payload: EncodedRoomMessagePayload): string {
  return `${ROOM_PAYLOAD_PREFIX}${JSON.stringify(payload)}`;
}

export function decodeRoomPayload(note: string | null): EncodedRoomMessagePayload {
  if (!note) return { kind: "text", text: "" };
  if (note.startsWith(ROOM_PAYLOAD_PREFIX)) {
    try {
      const parsed = JSON.parse(note.slice(ROOM_PAYLOAD_PREFIX.length)) as Partial<EncodedRoomMessagePayload>;
      return {
        kind: parsed.kind ?? "text",
        text: typeof parsed.text === "string" ? parsed.text : "",
        replyTo: parsed.replyTo ?? null,
        recipe: parsed.recipe ?? null,
        duel: parsed.duel ?? null,
        reactions: parsed.reactions && typeof parsed.reactions === "object" ? parsed.reactions : {},
      };
    } catch {
      return { kind: "text", text: note };
    }
  }
  return { kind: "text", text: note };
}

export const ROOM_FILTER_TAGS = [
  "all",
  "pasta",
  "weeknight",
  "spicy",
  "mealprep",
  "baking",
  "tacos",
] as const;

export const ROOM_REACTIONS = ["🔥", "🤤", "❤️", "👏"] as const;

export const ROOM_COVER_PRESETS = [
  "/marketing/Tomato basil pasta.png",
  "/food/meal1.jpg",
  "/food/meal2.jpg",
  "/food/meal3.jpg",
  "/food/meal4.jpg",
  "/food/meal5.jpg",
  "/food/meal6.jpg",
  "/onboarding/recipes/Chicken-Shawarma-8.jpg",
  "/onboarding/recipes/churros.webp",
];

export interface CuratedRoomSeed {
  slug: string;
  inviteCode: string;
  name: string;
  emoji: string;
  description: string;
  tags: string[];
  coverImage: string;
  pinnedTopic: string;
  starterMessages: Array<{
    kind: "text" | "recipe";
    authorName: string;
    authorAvatar: string;
    text: string;
    recipe?: RoomRecipeCard;
  }>;
}

export const CURATED_PUBLIC_ROOMS: CuratedRoomSeed[] = [
  {
    slug: "pasta-club",
    inviteCode: "pub_pasta",
    name: "Pasta Club",
    emoji: "🍝",
    description: "Cacio e pepe purists, spicy vodka apologists & weeknight carb lovers.",
    tags: ["pasta", "italian", "comfort"],
    coverImage: "/marketing/Tomato basil pasta.png",
    pinnedTopic: "Best 20-min sauce you can make from pantry staples?",
    starterMessages: [
      {
        kind: "text",
        authorName: "Marco",
        authorAvatar: "M",
        text: "Welcome to Pasta Club! Drop your go-to sauce or ask what to do with leftover herbs 👇",
      },
      {
        kind: "recipe",
        authorName: "Marco",
        authorAvatar: "M",
        text: "Starting the room off right — silky 15-min tomato basil pasta that tastes like Sunday.",
        recipe: {
          id: "seed-tomato-basil-pasta",
          title: "Silky Tomato Basil Pasta",
          image_url: "/marketing/Tomato basil pasta.png",
          cuisine: "Italian",
          total_time_minutes: 20,
          servings: 2,
          ingredients: [
            { name: "rigatoni or spaghetti", amount: "8", unit: "oz" },
            { name: "cherry tomatoes", amount: "2", unit: "cups" },
            { name: "garlic cloves, thinly sliced", amount: "4", unit: "" },
            { name: "fresh basil leaves", amount: "1", unit: "handful" },
            { name: "unsalted butter", amount: "2", unit: "tbsp" },
            { name: "Parmigiano-Reggiano, grated", amount: "1/2", unit: "cup" },
          ],
          steps: [
            "Boil pasta in generously salted water until 1 minute shy of al dente; reserve 1 cup pasta water.",
            "Sizzle sliced garlic in olive oil over medium-low heat until fragrant, then add cherry tomatoes and a pinch of salt until burst (about 6 minutes).",
            "Toss pasta straight into the pan with butter and splashes of pasta water until glossy.",
            "Kill the heat, fold in torn basil and Parmigiano, and serve immediately.",
          ],
        },
      },
    ],
  },
  {
    slug: "weeknight-20",
    inviteCode: "pub_weeknight",
    name: "20-Min Dinners",
    emoji: "⚡",
    description: "Fast, low-cleanup dinners when it's 7:30pm and you're seconds from ordering takeout.",
    tags: ["weeknight", "quick", "budget"],
    coverImage: "/food/meal1.jpg",
    pinnedTopic: "What are we cooking tonight instead of DoorDash?",
    starterMessages: [
      {
        kind: "text",
        authorName: "Marco",
        authorAvatar: "M",
        text: "Zero-guilt fast dinners only. Drop what saved you from takeout this week!",
      },
      {
        kind: "recipe",
        authorName: "Marco",
        authorAvatar: "M",
        text: "10-minute miso garlic butter noodles — beats delivery every single time.",
        recipe: {
          id: "seed-miso-butter-noodles",
          title: "10-Min Miso Garlic Butter Noodles",
          image_url: "/food/meal1.jpg",
          cuisine: "Asian Fusion",
          total_time_minutes: 12,
          servings: 2,
          ingredients: [
            { name: "ramen or udon noodles", amount: "2", unit: "packs" },
            { name: "white miso paste", amount: "2", unit: "tbsp" },
            { name: "unsalted butter", amount: "3", unit: "tbsp" },
            { name: "garlic cloves, minced", amount: "4", unit: "" },
            { name: "scallions, sliced", amount: "3", unit: "" },
            { name: "chili crisp", amount: "1", unit: "tbsp" },
          ],
          steps: [
            "Cook noodles according to package; save 1/2 cup starchy cooking water.",
            "Melt butter in a skillet, sizzle garlic for 45 seconds, then whisk in miso paste and a splash of noodle water.",
            "Toss noodles through the glossy miso butter, top with scallions and chili crisp.",
          ],
        },
      },
    ],
  },
  {
    slug: "spice-noodles",
    inviteCode: "pub_spicy",
    name: "Spice & Noodles",
    emoji: "🌶️",
    description: "Chili crisp on everything, dan dan noodles, crispy dumplings & fiery curries.",
    tags: ["spicy", "noodles", "asian"],
    coverImage: "/food/meal4.jpg",
    pinnedTopic: "Chili oil tier list + noodle upgrades",
    starterMessages: [
      {
        kind: "text",
        authorName: "Marco",
        authorAvatar: "M",
        text: "If it doesn't make your forehead sweat a little, add more chili crisp 🌶️",
      },
      {
        kind: "recipe",
        authorName: "Marco",
        authorAvatar: "M",
        text: "Rich coconut Thai curry noodles — slurpable broth in 20 minutes flat.",
        recipe: {
          id: "seed-thai-curry-noodles",
          title: "Coconut Red Curry Noodles",
          image_url: "/food/meal4.jpg",
          cuisine: "Thai",
          total_time_minutes: 20,
          servings: 2,
          ingredients: [
            { name: "rice noodles", amount: "8", unit: "oz" },
            { name: "red curry paste", amount: "2", unit: "tbsp" },
            { name: "full-fat coconut milk", amount: "1", unit: "can" },
            { name: "chicken or veggie broth", amount: "1", unit: "cup" },
            { name: "lime", amount: "1", unit: "" },
            { name: "fresh cilantro & chili oil", amount: "1", unit: "handful" },
          ],
          steps: [
            "Bloom red curry paste in a little oil for 1 minute until deeply aromatic.",
            "Pour in coconut milk and broth, simmer 6 minutes with a splash of soy or fish sauce.",
            "Add cooked rice noodles, squeeze fresh lime over the top, and finish with cilantro + chili oil.",
          ],
        },
      },
    ],
  },
  {
    slug: "meal-prep",
    inviteCode: "pub_mealprep",
    name: "Meal Prep & Protein",
    emoji: "🥗",
    description: "High-protein Sunday batch cooks that still taste genuinely good on Thursday.",
    tags: ["mealprep", "healthy", "highprotein"],
    coverImage: "/onboarding/recipes/Chicken-Shawarma-8.jpg",
    pinnedTopic: "Sunday prep roll call — what's in your containers?",
    starterMessages: [
      {
        kind: "text",
        authorName: "Marco",
        authorAvatar: "M",
        text: "No sad dry chicken breasts allowed here. Drop your best reheat-friendly bowls!",
      },
      {
        kind: "recipe",
        authorName: "Marco",
        authorAvatar: "M",
        text: "Sheet-pan spiced chicken shawarma — 4 lunches sorted in one pan.",
        recipe: {
          id: "seed-sheet-pan-shawarma",
          title: "Sheet-Pan Chicken Shawarma Bowls",
          image_url: "/onboarding/recipes/Chicken-Shawarma-8.jpg",
          cuisine: "Middle Eastern",
          total_time_minutes: 30,
          servings: 4,
          ingredients: [
            { name: "boneless chicken thighs", amount: "2", unit: "lbs" },
            { name: "cumin, paprika, turmeric & garlic powder", amount: "1", unit: "tbsp mix" },
            { name: "olive oil & lemon juice", amount: "3", unit: "tbsp" },
            { name: "Greek yogurt + garlic for sauce", amount: "1/2", unit: "cup" },
            { name: "rice, cucumber & pickled onions", amount: "4", unit: "bowls" },
          ],
          steps: [
            "Toss chicken thighs with spices, olive oil, lemon juice, and salt.",
            "Roast at 425°F for 22 minutes until charred at the edges; rest 5 minutes and slice.",
            "Pack over rice with crisp cucumbers and garlic yogurt sauce on the side.",
          ],
        },
      },
    ],
  },
  {
    slug: "late-night-bake",
    inviteCode: "pub_baking",
    name: "Baking & Sweet Tooth",
    emoji: "🍰",
    description: "Brown butter cookies, weekend sourdough, crispy churros & 10pm dessert cravings.",
    tags: ["baking", "dessert", "weekend"],
    coverImage: "/onboarding/recipes/churros.webp",
    pinnedTopic: "Show off your latest bake or crust crumb shot!",
    starterMessages: [
      {
        kind: "text",
        authorName: "Marco",
        authorAvatar: "M",
        text: "Bakers assemble! Drop your brown-butter secrets and weekend bake photos 🍪",
      },
    ],
  },
  {
    slug: "taco-grill",
    inviteCode: "pub_tacos",
    name: "Taco & Hosting Club",
    emoji: "🌮",
    description: "Street tacos, smash burgers, salsa debates & weekend hosting spreads.",
    tags: ["tacos", "grill", "hosting"],
    coverImage: "/food/meal3.jpg",
    pinnedTopic: "Hosting friends this weekend? Drop your menu here!",
    starterMessages: [
      {
        kind: "text",
        authorName: "Marco",
        authorAvatar: "M",
        text: "Crispy tortillas, bright salsa, cold drinks. What's on the menu for the weekend?",
      },
      {
        kind: "recipe",
        authorName: "Marco",
        authorAvatar: "M",
        text: "Charred chili fish tacos with crunchy lime slaw — crowd favorite every time.",
        recipe: {
          id: "seed-chili-fish-tacos",
          title: "Charred Chili Fish Tacos",
          image_url: "/food/meal3.jpg",
          cuisine: "Mexican",
          total_time_minutes: 25,
          servings: 4,
          ingredients: [
            { name: "flaky white fish (mahi or cod)", amount: "1.5", unit: "lbs" },
            { name: "chili powder, cumin & lime zest", amount: "2", unit: "tsp" },
            { name: "corn tortillas, charred", amount: "8", unit: "" },
            { name: "shredded cabbage + lime crema", amount: "2", unit: "cups" },
          ],
          steps: [
            "Rub fish with spices, salt, and oil; sear in a hot skillet 3 minutes per side until flaky and charred.",
            "Warm corn tortillas directly over a burner or dry pan.",
            "Pile fish onto tortillas with crunchy slaw, lime crema, and cilantro.",
          ],
        },
      },
    ],
  },
];

export function formatRoomTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return "just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) {
    return new Date(ts).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }
  const diffDays = Math.floor(diffSec / 86400);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
