import { createAdminClient } from "@/lib/supabase/admin";
import {
  CURATED_PUBLIC_ROOMS,
  ROOM_COVER_PRESETS,
  decodeRoomPayload,
  encodeRoomPayload,
  type CookingRoomSummary,
  type PinnedTableDish,
  type RoomMember,
  type RoomMessage,
  type RoomMetaPayload,
} from "@/lib/rooms";

type AdminClient = ReturnType<typeof createAdminClient>;

let curatedSeedCheckedAt = 0;
const SEED_CACHE_MS = 5 * 60 * 1000;

export function parseRoomMeta(prompt: string | null, fallbackName?: string): RoomMetaPayload {
  if (prompt) {
    try {
      const parsed = JSON.parse(prompt) as Partial<RoomMetaPayload>;
      return {
        isPublic: parsed.isPublic === true,
        isCurated: parsed.isCurated === true,
        slug: typeof parsed.slug === "string" ? parsed.slug : undefined,
        description: typeof parsed.description === "string" ? parsed.description : "",
        tags: Array.isArray(parsed.tags) ? parsed.tags.filter((t): t is string => typeof t === "string") : [],
        coverImage:
          typeof parsed.coverImage === "string" && parsed.coverImage
            ? parsed.coverImage
            : ROOM_COVER_PRESETS[0],
        pinnedTopic: typeof parsed.pinnedTopic === "string" && parsed.pinnedTopic.trim() ? parsed.pinnedTopic : null,
        pinnedDishes: Array.isArray(parsed.pinnedDishes) ? (parsed.pinnedDishes as PinnedTableDish[]) : [],
      };
    } catch {
      // fall through
    }
  }
  const idx = Math.abs((fallbackName ?? "room").split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0)) % ROOM_COVER_PRESETS.length;
  return {
    isPublic: false,
    isCurated: false,
    description: "Private cooking room — drop recipes, chat & share what you're making.",
    tags: [],
    coverImage: ROOM_COVER_PRESETS[idx],
    pinnedTopic: null,
    pinnedDishes: [],
  };
}

/**
 * Ensure the 6 curated public cooking rooms exist in `crews` + `potlucks` (`status = 'room_meta'`)
 * with starter Marco messages & recipes so Explore is immediately alive on Day 1.
 */
export async function ensureCuratedPublicRooms(admin: AdminClient, fallbackOwnerId: string): Promise<void> {
  if (Date.now() - curatedSeedCheckedAt < SEED_CACHE_MS) return;

  const codes = CURATED_PUBLIC_ROOMS.map((r) => r.inviteCode);
  const { data: existing } = await admin
    .from("crews")
    .select("id, invite_code")
    .in("invite_code", codes);

  const existingByCode = new Map((existing ?? []).map((c) => [c.invite_code as string, c.id as string]));

  // Prefer the oldest real account as owner so temporary test accounts never cascade-delete public rooms
  const { data: oldestProfile } = await admin
    .from("user_profiles")
    .select("user_id")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  const ownerId = (oldestProfile?.user_id as string | undefined) || fallbackOwnerId;

  for (const seed of CURATED_PUBLIC_ROOMS) {
    let crewId = existingByCode.get(seed.inviteCode);
    if (!crewId) {
      const { data: inserted } = await admin
        .from("crews")
        .insert({
          name: seed.name,
          emoji: seed.emoji,
          created_by: ownerId,
          invite_code: seed.inviteCode,
        })
        .select("id")
        .maybeSingle();

      if (inserted?.id) {
        crewId = inserted.id as string;
      } else {
        // Concurrent insert won the race — look it up
        const { data: refetched } = await admin
          .from("crews")
          .select("id")
          .eq("invite_code", seed.inviteCode)
          .maybeSingle();
        crewId = refetched?.id as string | undefined;
      }
    }

    if (!crewId) continue;

    // Ensure room_meta row exists
    const { data: metaRow } = await admin
      .from("potlucks")
      .select("id")
      .eq("crew_id", crewId)
      .eq("status", "room_meta")
      .maybeSingle();

    if (!metaRow) {
      const meta: RoomMetaPayload = {
        isPublic: true,
        isCurated: true,
        slug: seed.slug,
        description: seed.description,
        tags: seed.tags,
        coverImage: seed.coverImage,
        pinnedTopic: seed.pinnedTopic,
        pinnedDishes: [],
      };
      await admin.from("potlucks").insert({
        crew_id: crewId,
        theme: seed.name,
        emoji: seed.emoji,
        prompt: JSON.stringify(meta),
        deadline: null,
        created_by: ownerId,
        status: "room_meta",
      });
    }

    // Ensure starter messages exist if the room currently has 0 messages
    const { count } = await admin
      .from("cooks")
      .select("id", { count: "exact", head: true })
      .eq("crew_id", crewId);

    if ((count ?? 0) === 0 && seed.starterMessages.length > 0) {
      const now = Date.now();
      const starterRows = seed.starterMessages.map((m, idx) => ({
        user_id: ownerId,
        crew_id: crewId,
        title: m.recipe?.title ?? null,
        note: encodeRoomPayload({
          kind: m.kind,
          text: m.text,
          recipe: m.recipe ?? null,
          reactions: idx === 1 ? { "🔥": ["marco-seed-1", "marco-seed-2"], "🤤": ["marco-seed-3"] } : {},
        }),
        photo_url: m.recipe?.image_url ?? null,
        card_treatment: m.kind === "recipe" ? "room_recipe" : "room_msg",
        author_name: m.authorName,
        author_avatar: m.authorAvatar,
        created_at: new Date(now - (seed.starterMessages.length - idx) * 90_000).toISOString(),
      }));
      const { error: seedMsgErr } = await admin.from("cooks").insert(starterRows);
      if (seedMsgErr) {
        console.error("Seed room starter messages error:", seed.slug, seedMsgErr);
      }
    }
  }

  curatedSeedCheckedAt = Date.now();
}

export function mapCookRowToMessage(row: Record<string, unknown>): RoomMessage {
  const treatment = String(row.card_treatment ?? "");
  const payload = decodeRoomPayload(row.note as string | null);
  let kind = payload.kind;
  if (!String(row.note ?? "").startsWith("__room_v1__:")) {
    if (treatment === "room_recipe") kind = "recipe";
    else if (treatment === "room_duel") kind = "duel";
    else if (treatment === "room_cook" || row.photo_url) kind = "cook";
    else kind = "text";
  }

  const authorName = (row.author_name as string) || "Chef";
  const authorAvatar = (row.author_avatar as string) || authorName.slice(0, 1).toUpperCase();

  return {
    id: String(row.id),
    roomId: String(row.crew_id ?? ""),
    kind,
    userId: (row.user_id as string | null) ?? null,
    authorName,
    authorAvatar,
    text: payload.text || (kind === "cook" && row.title ? String(row.title) : ""),
    photoUrl: (row.photo_url as string | null) ?? null,
    replyTo: payload.replyTo ?? null,
    recipe: payload.recipe ?? null,
    duel: payload.duel ?? null,
    reactions: payload.reactions ?? {},
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export async function getUserIdentity(admin: AdminClient, userId: string, fallbackEmail?: string | null) {
  const { data: profile } = await admin
    .from("user_profiles")
    .select("display_name")
    .eq("user_id", userId)
    .maybeSingle();
  const name =
    (profile?.display_name as string | null)?.trim() ||
    fallbackEmail?.split("@")[0] ||
    "Chef";
  return {
    id: userId,
    name,
    avatar: name.slice(0, 1).toUpperCase(),
  };
}

export async function listRoomsForUser(userId: string): Promise<{
  myRooms: CookingRoomSummary[];
  exploreRooms: CookingRoomSummary[];
}> {
  const admin = createAdminClient();
  await ensureCuratedPublicRooms(admin, userId);

  const [{ data: myMemberships }, { data: publicMetaRows }] = await Promise.all([
    admin.from("crew_members").select("crew_id").eq("user_id", userId),
    admin.from("potlucks").select("crew_id, prompt").eq("status", "room_meta"),
  ]);

  const myCrewIds = new Set((myMemberships ?? []).map((m) => m.crew_id as string));
  const metaByCrew = new Map<string, RoomMetaPayload>();
  const publicCrewIds = new Set<string>();

  for (const row of publicMetaRows ?? []) {
    const crewId = row.crew_id as string;
    const meta = parseRoomMeta(row.prompt as string | null);
    metaByCrew.set(crewId, meta);
    if (meta.isPublic) publicCrewIds.add(crewId);
  }

  const allIds = [...new Set([...myCrewIds, ...publicCrewIds])];
  if (allIds.length === 0) return { myRooms: [], exploreRooms: [] };

  const [{ data: crews }, { data: allMembers }, { data: recentRows }] = await Promise.all([
    admin.from("crews").select("id, name, emoji, invite_code, created_at").in("id", allIds),
    admin.from("crew_members").select("crew_id, user_id").in("crew_id", allIds),
    admin
      .from("cooks")
      .select("id, crew_id, title, note, photo_url, card_treatment, author_name, author_avatar, user_id, created_at")
      .in("crew_id", allIds)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const memberCounts = new Map<string, number>();
  for (const m of allMembers ?? []) {
    const cid = m.crew_id as string;
    memberCounts.set(cid, (memberCounts.get(cid) ?? 0) + 1);
  }

  const lastMsgByCrew = new Map<string, { authorName: string; preview: string; createdAt: string }>();
  for (const row of recentRows ?? []) {
    const cid = row.crew_id as string;
    if (!cid || lastMsgByCrew.has(cid)) continue;
    const msg = mapCookRowToMessage(row as Record<string, unknown>);
    const preview =
      msg.kind === "recipe" && msg.recipe
        ? `Dropped recipe: ${msg.recipe.title}`
        : msg.kind === "duel"
        ? "⚡ Started a Dinner Duel"
        : msg.kind === "cook"
        ? `📸 ${msg.text || "Shared a cook"}`
        : msg.text || "Joined the room";
    lastMsgByCrew.set(cid, {
      authorName: msg.authorName,
      preview,
      createdAt: msg.createdAt,
    });
  }

  const summaries: CookingRoomSummary[] = (crews ?? []).map((c) => {
    const id = c.id as string;
    const meta = metaByCrew.get(id) ?? parseRoomMeta(null, c.name as string);
    const rawCount = memberCounts.get(id) ?? 0;
    return {
      id,
      name: (c.name as string) || "Cooking Room",
      emoji: (c.emoji as string) || "🍳",
      description: meta.description,
      tags: meta.tags,
      coverImage: meta.coverImage,
      isPublic: meta.isPublic,
      isCurated: meta.isCurated === true,
      inviteCode: (c.invite_code as string) || "",
      memberCount: Math.max(meta.isCurated ? 1 : 0, rawCount),
      isMember: myCrewIds.has(id),
      pinnedTopic: meta.pinnedTopic,
      pinnedDishes: meta.pinnedDishes,
      lastMessage: lastMsgByCrew.get(id) ?? null,
      createdAt: String(c.created_at ?? new Date().toISOString()),
    };
  });

  const sortRecent = (a: CookingRoomSummary, b: CookingRoomSummary) => {
    const ta = a.lastMessage ? Date.parse(a.lastMessage.createdAt) : Date.parse(a.createdAt);
    const tb = b.lastMessage ? Date.parse(b.lastMessage.createdAt) : Date.parse(b.createdAt);
    return tb - ta;
  };

  const curatedOrder = new Map(CURATED_PUBLIC_ROOMS.map((r, i) => [r.inviteCode, i]));
  const myRooms = summaries.filter((r) => r.isMember).sort(sortRecent);
  const exploreRooms = summaries
    .filter((r) => r.isPublic)
    .sort((a, b) => {
      if (b.memberCount !== a.memberCount) return b.memberCount - a.memberCount;
      const ca = curatedOrder.get(a.inviteCode) ?? 999;
      const cb = curatedOrder.get(b.inviteCode) ?? 999;
      if (ca !== cb) return ca - cb;
      return sortRecent(a, b);
    });

  return { myRooms, exploreRooms };
}

export async function resolveRoomId(admin: AdminClient, idOrLegacyPotluckId: string): Promise<string | null> {
  const { data: crew } = await admin.from("crews").select("id").eq("id", idOrLegacyPotluckId).maybeSingle();
  if (crew?.id) return crew.id as string;
  // Backwards compatibility for old /potluck/<potluck_id> URLs
  const { data: legacy } = await admin.from("potlucks").select("crew_id").eq("id", idOrLegacyPotluckId).maybeSingle();
  if (legacy?.crew_id) return legacy.crew_id as string;
  // Also allow invite_code lookup directly!
  const { data: byCode } = await admin
    .from("crews")
    .select("id")
    .eq("invite_code", idOrLegacyPotluckId.toLowerCase())
    .maybeSingle();
  if (byCode?.id) return byCode.id as string;
  return null;
}

export async function getRoomDetail(
  idOrLegacy: string,
  userId: string,
  userEmail?: string | null,
  inviteCode?: string | null
): Promise<{
  room: CookingRoomSummary;
  members: RoomMember[];
  messages: RoomMessage[];
  savedTitles: string[];
} | null> {
  const admin = createAdminClient();
  const roomId = await resolveRoomId(admin, idOrLegacy);
  if (!roomId) return null;

  const [{ data: crew }, { data: metaRow }, { data: memberRows }] = await Promise.all([
    admin.from("crews").select("id, name, emoji, invite_code, created_by, created_at").eq("id", roomId).maybeSingle(),
    admin.from("potlucks").select("id, prompt").eq("crew_id", roomId).eq("status", "room_meta").maybeSingle(),
    admin.from("crew_members").select("user_id, role, display_name, avatar").eq("crew_id", roomId),
  ]);

  if (!crew) return null;

  const meta = parseRoomMeta((metaRow?.prompt as string | null) ?? null, crew.name as string);
  let isMember = (memberRows ?? []).some((m) => m.user_id === userId);

  // Auto-join if user arrived via valid invite link!
  if (!isMember && inviteCode && inviteCode.toLowerCase() === String(crew.invite_code ?? "").toLowerCase()) {
    const me = await getUserIdentity(admin, userId, userEmail);
    const { error } = await admin.from("crew_members").insert({
      crew_id: roomId,
      user_id: userId,
      role: "member",
      display_name: me.name,
      avatar: me.avatar,
    });
    if (!error || error.code === "23505") {
      isMember = true;
      (memberRows ?? []).push({
        user_id: userId,
        role: "member",
        display_name: me.name,
        avatar: me.avatar,
      });
    }
  }

  // Private room without membership or invite code -> forbidden (null)
  if (!meta.isPublic && !isMember) {
    return null;
  }

  const [{ data: msgRows }, { data: userRecipes }] = await Promise.all([
    admin
      .from("cooks")
      .select("id, crew_id, title, note, photo_url, card_treatment, author_name, author_avatar, user_id, created_at")
      .eq("crew_id", roomId)
      .order("created_at", { ascending: true })
      .limit(120),
    admin.from("recipes").select("title").eq("user_id", userId).limit(300),
  ]);

  const messages = (msgRows ?? []).map((r) => mapCookRowToMessage(r as Record<string, unknown>));
  const members: RoomMember[] = (memberRows ?? []).map((m) => {
    const nm = (m.display_name as string | null) || "Chef";
    return {
      id: m.user_id as string,
      name: nm,
      avatar: (m.avatar as string | null) || nm.slice(0, 1).toUpperCase(),
      role: (m.role as string) || "member",
      isYou: m.user_id === userId,
    };
  });

  const lastMsg = messages.length > 0 ? messages[messages.length - 1] : null;
  const room: CookingRoomSummary = {
    id: roomId,
    name: (crew.name as string) || "Cooking Room",
    emoji: (crew.emoji as string) || "🍳",
    description: meta.description,
    tags: meta.tags,
    coverImage: meta.coverImage,
    isPublic: meta.isPublic,
    isCurated: meta.isCurated === true,
    inviteCode: (crew.invite_code as string) || "",
    memberCount: Math.max(meta.isCurated ? 1 : 0, members.length),
    isMember,
    pinnedTopic: meta.pinnedTopic,
    pinnedDishes: meta.pinnedDishes,
    lastMessage: lastMsg
      ? {
          authorName: lastMsg.authorName,
          preview: lastMsg.text || lastMsg.recipe?.title || "Shared a post",
          createdAt: lastMsg.createdAt,
        }
      : null,
    createdAt: String(crew.created_at ?? new Date().toISOString()),
  };

  const savedTitles = (userRecipes ?? [])
    .map((r) => String(r.title ?? "").trim().toLowerCase())
    .filter(Boolean);

  return { room, members, messages, savedTitles };
}

export async function saveRoomMeta(
  admin: AdminClient,
  roomId: string,
  ownerId: string,
  roomName: string,
  roomEmoji: string,
  meta: RoomMetaPayload
): Promise<void> {
  const { data: existing } = await admin
    .from("potlucks")
    .select("id")
    .eq("crew_id", roomId)
    .eq("status", "room_meta")
    .maybeSingle();

  if (existing?.id) {
    await admin
      .from("potlucks")
      .update({ prompt: JSON.stringify(meta), theme: roomName, emoji: roomEmoji })
      .eq("id", existing.id);
  } else {
    await admin.from("potlucks").insert({
      crew_id: roomId,
      theme: roomName,
      emoji: roomEmoji,
      prompt: JSON.stringify(meta),
      deadline: null,
      created_by: ownerId,
      status: "room_meta",
    });
  }
}
