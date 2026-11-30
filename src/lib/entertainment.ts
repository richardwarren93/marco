// Shared deterministic content, vibes, personas, and helpers for Marco's
// AI × Entertainment × Social layer:
//   1. Daily Craving ("Food Wordle" daily showdown + takeout markup guess)
//   2. 15-Second Dinner Duel (2–6 player rapid swipe + match verdict)
//   3. Kitchen Receipt & Taste Aura (auto-generated identity artifact)
//   4. Taste Twins (strangers who share your exact palate)

export interface DuelDish {
  id: string;
  recipeId: string | null;
  title: string;
  image: string;
  totalTime: number;
  mealType: string;
  homeCost: number;
  takeoutCost: number;
  vibeTag: string;
}

export interface DuelPlayer {
  id: string;
  name: string;
  picks: string[]; // dish ids they swiped "YES" on
  submittedAt: string;
}

export interface StoredDuel {
  id: string;
  hostId: string;
  hostName: string;
  vibe: string;
  vibeLabel: string;
  dishes: DuelDish[];
  players: DuelPlayer[];
  verdict?: string;
  createdAt: string;
}

export interface DailyChallenge {
  dayNumber: number;
  dateISO: string;
  prompt: string;
  left: {
    id: string;
    title: string;
    image: string;
    cookTime: string;
    homeCost: number;
    takeoutCost: number;
    basePct: number; // baseline community split so Day 1 feels alive
    roast: string;
    vibe: string;
  };
  right: {
    id: string;
    title: string;
    image: string;
    cookTime: string;
    homeCost: number;
    takeoutCost: number;
    basePct: number;
    roast: string;
    vibe: string;
  };
}

export const DUEL_VIBES = [
  { id: "weeknight-fast", label: "20-Min & Craveable", emoji: "⚡", blurb: "Fast, loud flavor, zero dishes pileup" },
  { id: "cozy-cheap", label: "Cozy Under $8", emoji: "💸", blurb: "Destroys DoorDash on price & comfort" },
  { id: "spicy-bold", label: "Spicy & Bold", emoji: "🌶️", blurb: "Chili oil, garlic, late-night energy" },
  { id: "impress", label: "Date Night / Hosting", emoji: "✨", blurb: "Looks like a $60 restaurant plate" },
  { id: "my-kitchen", label: "From My Saved Recipes", emoji: "📖", blurb: "Duel using dishes already in your kitchen" },
] as const;

// Rich fallback dish pool with guaranteed local fast-loading food photography.
export const CURATED_DISH_POOL: DuelDish[] = [
  {
    id: "cur-mapo",
    recipeId: null,
    title: "Sichuan Mapo Tofu",
    image: "/onboarding/recipes/mapo-tofu.jpg",
    totalTime: 25,
    mealType: "dinner",
    homeCost: 6,
    takeoutCost: 24,
    vibeTag: "spicy · umami",
  },
  {
    id: "cur-scampi",
    recipeId: null,
    title: "Garlic Shrimp Scampi",
    image: "/onboarding/recipes/shrimp scampi.jpg",
    totalTime: 20,
    mealType: "dinner",
    homeCost: 8,
    takeoutCost: 29,
    vibeTag: "20 min · garlicky",
  },
  {
    id: "cur-shawarma",
    recipeId: null,
    title: "Sheet-Pan Chicken Shawarma",
    image: "/onboarding/recipes/Chicken-Shawarma-8.jpg",
    totalTime: 30,
    mealType: "dinner",
    homeCost: 7,
    takeoutCost: 25,
    vibeTag: "one-pan · smoky",
  },
  {
    id: "cur-salmon",
    recipeId: null,
    title: "Glazed Salmon Teriyaki",
    image: "/onboarding/recipes/salmon terriyaki.jpg",
    totalTime: 20,
    mealType: "dinner",
    homeCost: 9,
    takeoutCost: 31,
    vibeTag: "20 min · sweet-savory",
  },
  {
    id: "cur-alfredo",
    recipeId: null,
    title: "Silky Fettuccine Alfredo",
    image: "/onboarding/recipes/fettuccine-alfredo.jpg",
    totalTime: 20,
    mealType: "dinner",
    homeCost: 5,
    takeoutCost: 26,
    vibeTag: "cozy · under $6",
  },
  {
    id: "cur-biryani",
    recipeId: null,
    title: "Spiced Lamb Biryani",
    image: "/onboarding/recipes/lamb-biryani-83e5c3d.jpg",
    totalTime: 45,
    mealType: "dinner",
    homeCost: 9,
    takeoutCost: 32,
    vibeTag: "aromatic · feast",
  },
  {
    id: "cur-brisket",
    recipeId: null,
    title: "Smoky Pepper-Crust Brisket",
    image: "/onboarding/recipes/smoked-brisket.jpg",
    totalTime: 50,
    mealType: "dinner",
    homeCost: 11,
    takeoutCost: 38,
    vibeTag: "smoky · weekend",
  },
  {
    id: "cur-tabbouleh",
    recipeId: null,
    title: "Bright Herb Tabbouleh Bowl",
    image: "/onboarding/recipes/tabbouleh.jpg",
    totalTime: 15,
    mealType: "lunch",
    homeCost: 5,
    takeoutCost: 21,
    vibeTag: "15 min · fresh",
  },
  {
    id: "cur-churros",
    recipeId: null,
    title: "Crispy Cinnamon Churros",
    image: "/onboarding/recipes/churros.webp",
    totalTime: 25,
    mealType: "snack",
    homeCost: 4,
    takeoutCost: 18,
    vibeTag: "sweet · crispy",
  },
];

// Deterministic daily pairs (everyone on Marco plays the same Daily Craving each day).
const DAILY_PAIRS: Array<{
  prompt: string;
  leftIdx: number;
  rightIdx: number;
  leftPct: number;
  leftRoast: string;
  rightRoast: string;
}> = [
  {
    prompt: "It's 7:15pm and you're starving. One pan only:",
    leftIdx: 0,
    rightIdx: 1,
    leftPct: 58,
    leftRoast: "Certified chili-oil loyalist. You refuse to eat bland food even on a Tuesday.",
    rightRoast: "Butter + garlic = instant serotonin. You want restaurant energy in 20 minutes flat.",
  },
  {
    prompt: "You just deleted DoorDash. What's saving you tonight?",
    leftIdx: 4,
    rightIdx: 2,
    leftPct: 52,
    leftRoast: "Pure comfort maximalist. Carbs + parmesan solves 90% of life's problems.",
    rightRoast: "Smart weeknight tactician — one sheet pan, zero mess, tastes like a $25 bowl.",
  },
  {
    prompt: "Friday night in, sweatpants on, good show queued:",
    leftIdx: 3,
    rightIdx: 5,
    leftPct: 61,
    leftRoast: "Effortless clean-plate energy — glazed salmon in 20 mins beats a $31 takeout box every time.",
    rightRoast: "Main-character kitchen aura. You're willing to toast whole spices at 8pm and everyone respects it.",
  },
  {
    prompt: "Hosting 3 friends with $25 total. Pick the centerpiece:",
    leftIdx: 2,
    rightIdx: 4,
    leftPct: 64,
    leftRoast: "Crowd-pleaser genius. Everyone builds their own plate and thinks you cooked all afternoon.",
    rightRoast: "Classic high-ROI move — $5 of pasta that feels like a $100 trattoria bill.",
  },
  {
    prompt: "Midnight craving check — which one wins?",
    leftIdx: 0,
    rightIdx: 8,
    leftPct: 55,
    leftRoast: "Savory-over-sweet purist. Late-night spicy tofu hits harder than any dessert.",
    rightRoast: "Sweet-tooth chaotic good. Hot cinnamon sugar at 10pm is undefeated.",
  },
  {
    prompt: "Reset Sunday — light & bright or slow & smoky?",
    leftIdx: 7,
    rightIdx: 6,
    leftPct: 44,
    leftRoast: "Crisp, herby, hydrated. Your fridge looks like a Pinterest board.",
    rightRoast: "Zero compromises on Sunday. If the house doesn't smell incredible, what's the point?",
  },
];

export function getDailyChallenge(dateISO: string): DailyChallenge {
  const epochMs = Date.parse("2026-01-01T00:00:00Z");
  const curMs = Date.parse(`${dateISO}T00:00:00Z`);
  const diffDays = Number.isNaN(curMs) ? 1 : Math.max(1, Math.floor((curMs - epochMs) / 86400000) + 1);
  const pair = DAILY_PAIRS[(diffDays - 1) % DAILY_PAIRS.length];
  const leftDish = CURATED_DISH_POOL[pair.leftIdx];
  const rightDish = CURATED_DISH_POOL[pair.rightIdx];

  return {
    dayNumber: diffDays,
    dateISO,
    prompt: pair.prompt,
    left: {
      id: leftDish.id,
      title: leftDish.title,
      image: leftDish.image,
      cookTime: `${leftDish.totalTime}m`,
      homeCost: leftDish.homeCost,
      takeoutCost: leftDish.takeoutCost,
      basePct: pair.leftPct,
      roast: pair.leftRoast,
      vibe: leftDish.vibeTag,
    },
    right: {
      id: rightDish.id,
      title: rightDish.title,
      image: rightDish.image,
      cookTime: `${rightDish.totalTime}m`,
      homeCost: rightDish.homeCost,
      takeoutCost: rightDish.takeoutCost,
      basePct: 100 - pair.leftPct,
      roast: pair.rightRoast,
      vibe: rightDish.vibeTag,
    },
  };
}

export function computeDuelResults(duel: StoredDuel) {
  const voteCounts = new Map<string, string[]>();
  for (const d of duel.dishes) voteCounts.set(d.id, []);
  for (const p of duel.players) {
    for (const dishId of p.picks) {
      const list = voteCounts.get(dishId);
      if (list && !list.includes(p.name)) list.push(p.name);
    }
  }

  const ranked = duel.dishes
    .map((dish) => {
      const voters = voteCounts.get(dish.id) ?? [];
      return {
        dish,
        voters,
        votes: voters.length,
        unanimous: duel.players.length > 1 && voters.length === duel.players.length,
      };
    })
    .sort((a, b) => b.votes - a.votes || a.dish.totalTime - b.dish.totalTime);

  const winner = ranked[0] ?? null;

  // Compute group compatibility % based on pairwise agreement across all 5 dishes
  let compatibilityPct = 100;
  if (duel.players.length >= 2 && duel.dishes.length > 0) {
    let pairs = 0;
    let agreements = 0;
    for (let i = 0; i < duel.players.length; i++) {
      const setA = new Set(duel.players[i].picks);
      for (let j = i + 1; j < duel.players.length; j++) {
        const setB = new Set(duel.players[j].picks);
        let matched = 0;
        for (const d of duel.dishes) {
          if (setA.has(d.id) === setB.has(d.id)) matched++;
        }
        agreements += matched / duel.dishes.length;
        pairs++;
      }
    }
    const raw = pairs > 0 ? agreements / pairs : 0.75;
    // Scale slightly so 40-100% feels punchy and fun, never 0%
    compatibilityPct = Math.max(42, Math.min(99, Math.round(raw * 100)));
  }

  const perPersonSavings = winner ? Math.max(12, winner.dish.takeoutCost - winner.dish.homeCost) : 20;
  const groupSavings = perPersonSavings * Math.max(2, duel.players.length);

  return { ranked, winner, compatibilityPct, perPersonSavings, groupSavings };
}

export function buildFallbackVerdict(duel: StoredDuel): string {
  const { winner, compatibilityPct, groupSavings } = computeDuelResults(duel);
  const names = duel.players.map((p) => p.name);
  if (!winner) return "Everyone's indecisive — flip a coin and save $40 vs DoorDash.";
  if (names.length < 2) {
    return `${names[0] || "You"} locked in ${winner.dish.title}. Send this link to see if your people pass the vibe check.`;
  }
  const pairLabel = names.length === 2 ? `${names[0]} & ${names[1]}` : `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;
  if (winner.unanimous) {
    return `Unanimous lock: ${pairLabel} (${compatibilityPct}% taste match) both want ${winner.dish.title}. Cook it together and keep ~$${groupSavings} out of DoorDash's pocket.`;
  }
  return `${pairLabel} hit ${compatibilityPct}% compatibility — ${winner.dish.title} takes the crown and saves ~$${groupSavings} vs ordering in.`;
}

export function encodeDuelToken(hostId: string, duelId: string): string {
  // Compact URL-safe token: base64url("hostId:duelId")
  return Buffer.from(`${hostId}:${duelId}`, "utf8").toString("base64url");
}

export function decodeDuelToken(token: string): { hostId: string; duelId: string } | null {
  try {
    const raw = Buffer.from(token, "base64url").toString("utf8");
    const idx = raw.lastIndexOf(":");
    if (idx <= 0) return null;
    const hostId = raw.slice(0, idx);
    const duelId = raw.slice(idx + 1);
    if (!hostId || !duelId) return null;
    return { hostId, duelId };
  } catch {
    return null;
  }
}

export function buildKitchenPersona(scores: {
  sweet: number;
  savory: number;
  richness: number;
  tangy: number;
  spicy: number;
}, topCuisine?: string): { title: string; aura: string; emoji: string } {
  const entries = [
    { key: "spicy", val: scores.spicy },
    { key: "savory", val: scores.savory },
    { key: "richness", val: scores.richness },
    { key: "tangy", val: scores.tangy },
    { key: "sweet", val: scores.sweet },
  ].sort((a, b) => b.val - a.val);

  const primary = entries[0]?.key ?? "savory";
  const secondary = entries[1]?.key ?? "richness";

  if (primary === "spicy" && secondary === "savory") {
    return {
      title: "Midnight Chili-Oil Alchemist",
      aura: "High heat, deep umami, zero patience for bland takeout",
      emoji: "🌶️",
    };
  }
  if (primary === "richness") {
    return {
      title: "Velvet Comfort Maximalist",
      aura: "Butter, garlic, and $6 home dishes that feel like a $40 bistro",
      emoji: "🧈",
    };
  }
  if (primary === "tangy") {
    return {
      title: "Citrus & Acid Perfectionist",
      aura: "Fresh herbs, bright crunch, and effortless weeknight energy",
      emoji: "🍋",
    };
  }
  if (primary === "sweet") {
    return {
      title: "Golden-Hour Sweet Strategist",
      aura: "Caramelized glazes, warm bakes, and always room for dessert",
      emoji: "🍯",
    };
  }
  if (topCuisine?.toLowerCase() === "asian") {
    return {
      title: "20-Minute Wok Tactician",
      aura: "Fast, savory, and quietly out-cooking half the delivery apps",
      emoji: "🥢",
    };
  }
  return {
    title: "Quietly Elite Home Chef",
    aura: "Bold savory instincts with serious anti-DoorDash discipline",
    emoji: "🍳",
  };
}
