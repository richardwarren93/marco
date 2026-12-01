import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  ROOM_REACTIONS,
  decodeRoomPayload,
  encodeRoomPayload,
  type PinnedTableDish,
  type RoomDuelCard,
  type RoomRecipeCard,
  type RoomReplyRef,
} from "@/lib/rooms";
import {
  getRoomDetail,
  getUserIdentity,
  mapCookRowToMessage,
  parseRoomMeta,
  resolveRoomId,
  saveRoomMeta,
} from "@/lib/rooms-server";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const { id } = await context.params;
  const invite = new URL(request.url).searchParams.get("invite");

  const detail = await getRoomDetail(id, user.id, user.email, invite);
  if (!detail) {
    return NextResponse.json({ error: "Room not found or invite required." }, { status: 404 });
  }

  return NextResponse.json(
    { userId: user.id, ...detail },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const { id: rawId } = await context.params;
  const admin = createAdminClient();
  const roomId = await resolveRoomId(admin, rawId);
  if (!roomId) return NextResponse.json({ error: "Room not found." }, { status: 404 });

  const [{ data: crew }, { data: metaRow }, { data: membership }] = await Promise.all([
    admin.from("crews").select("id, name, emoji, invite_code, created_by").eq("id", roomId).maybeSingle(),
    admin.from("potlucks").select("id, prompt").eq("crew_id", roomId).eq("status", "room_meta").maybeSingle(),
    admin.from("crew_members").select("id").eq("crew_id", roomId).eq("user_id", user.id).maybeSingle(),
  ]);

  if (!crew) return NextResponse.json({ error: "Room not found." }, { status: 404 });
  const meta = parseRoomMeta((metaRow?.prompt as string | null) ?? null, crew.name as string);
  const isMember = !!membership;

  const contentType = request.headers.get("content-type") || "";
  const me = await getUserIdentity(admin, user.id, user.email);

  // ── Multipart form: Cook photo upload straight into the room ──────────────
  if (contentType.includes("multipart/form-data")) {
    if (!isMember) return NextResponse.json({ error: "Join the room first." }, { status: 403 });
    const form = await request.formData();
    const title = String(form.get("title") ?? "").trim().slice(0, 120);
    const caption = String(form.get("caption") ?? "").trim().slice(0, 500);
    const file = form.get("photo");

    let photoUrl: string | null = null;
    if (file instanceof File && file.size > 0) {
      if (file.size > 6 * 1024 * 1024) {
        return NextResponse.json({ error: "Photo must be under 6MB." }, { status: 400 });
      }
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
      const path = `rooms/${roomId}/${Date.now()}-${randomBytes(4).toString("hex")}.${ext}`;
      const buffer = Buffer.from(await file.arrayBuffer());
      const { error: uploadErr } = await admin.storage
        .from("feed-images")
        .upload(path, buffer, { contentType: file.type || "image/jpeg", upsert: false });
      if (uploadErr) {
        return NextResponse.json({ error: `Photo upload failed: ${uploadErr.message}` }, { status: 500 });
      }
      photoUrl = admin.storage.from("feed-images").getPublicUrl(path).data.publicUrl;
    }

    if (!photoUrl && !title && !caption) {
      return NextResponse.json({ error: "Add a photo or dish name." }, { status: 400 });
    }

    const displayText = caption || (title ? `Just cooked ${title}!` : "Fresh out of the kitchen");
    const { data: inserted, error } = await admin
      .from("cooks")
      .insert({
        user_id: user.id,
        crew_id: roomId,
        title: title || null,
        note: encodeRoomPayload({
          kind: "cook",
          text: displayText,
          reactions: {},
        }),
        photo_url: photoUrl,
        card_treatment: "room_cook",
        author_name: me.name,
        author_avatar: me.avatar,
      })
      .select("*")
      .single();

    if (error || !inserted) {
      return NextResponse.json({ error: "Could not post cook photo." }, { status: 500 });
    }
    return NextResponse.json({ message: mapCookRowToMessage(inserted as Record<string, unknown>) }, { status: 201 });
  }

  // ── JSON actions ──────────────────────────────────────────────────────────
  const body = await request.json().catch(() => ({}));
  const action = String(body.action ?? "");

  // 1. Join room (public room OR matching invite code)
  if (action === "join") {
    const inviteCode = typeof body.inviteCode === "string" ? body.inviteCode.trim().toLowerCase() : "";
    if (!meta.isPublic && inviteCode !== String(crew.invite_code ?? "").toLowerCase()) {
      return NextResponse.json({ error: "This room is private — ask a friend for the invite link." }, { status: 403 });
    }
    if (!isMember) {
      const { error } = await admin.from("crew_members").insert({
        crew_id: roomId,
        user_id: user.id,
        role: "member",
        display_name: me.name,
        avatar: me.avatar,
      });
      if (error && error.code !== "23505") {
        return NextResponse.json({ error: "Could not join room." }, { status: 500 });
      }
    }
    return NextResponse.json({ joined: true });
  }

  // 2. Leave room
  if (action === "leave") {
    await admin.from("crew_members").delete().eq("crew_id", roomId).eq("user_id", user.id);
    return NextResponse.json({ left: true });
  }

  // 3. Save a recipe card directly from chat (+ save button — allowed for public room readers too!)
  if (action === "save_recipe") {
    if (!meta.isPublic && !isMember) {
      return NextResponse.json({ error: "Join the room first." }, { status: 403 });
    }
    const recipeInput = body.recipe as RoomRecipeCard | undefined;
    if (!recipeInput?.title) {
      return NextResponse.json({ error: "Missing recipe details." }, { status: 400 });
    }

    // Avoid duplicate save by title
    const { data: dup } = await admin
      .from("recipes")
      .select("id")
      .eq("user_id", user.id)
      .ilike("title", recipeInput.title)
      .maybeSingle();
    if (dup?.id) {
      return NextResponse.json({ recipeId: dup.id, alreadySaved: true });
    }

    // If recipeInput.id is a real UUID in recipes, clone full ingredients & steps from DB
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(recipeInput.id || "");
    let fullSource: Record<string, unknown> | null = null;
    if (isUuid) {
      const { data: src } = await admin
        .from("recipes")
        .select(
          "title, description, source_url, source_platform, image_url, ingredients, steps, prep_time_minutes, cook_time_minutes, servings, tags, meal_type, calories, protein_g, carbs_g, fat_g, fiber_g"
        )
        .eq("id", recipeInput.id)
        .maybeSingle();
      if (src) fullSource = src as Record<string, unknown>;
    }

    const insertRow = fullSource
      ? {
          user_id: user.id,
          title: fullSource.title,
          description: fullSource.description ?? `Saved from ${crew.name}`,
          source_url: fullSource.source_url ?? null,
          source_platform: fullSource.source_platform ?? "other",
          image_url: fullSource.image_url ?? recipeInput.image_url ?? null,
          ingredients: fullSource.ingredients ?? [],
          steps: fullSource.steps ?? [],
          prep_time_minutes: fullSource.prep_time_minutes ?? null,
          cook_time_minutes: fullSource.cook_time_minutes ?? null,
          servings: fullSource.servings ?? 2,
          tags: fullSource.tags ?? [],
          meal_type: fullSource.meal_type ?? "dinner",
          calories: fullSource.calories ?? null,
          protein_g: fullSource.protein_g ?? null,
          carbs_g: fullSource.carbs_g ?? null,
          fat_g: fullSource.fat_g ?? null,
          fiber_g: fullSource.fiber_g ?? null,
        }
      : {
          user_id: user.id,
          title: recipeInput.title,
          description: `Saved from ${crew.name}`,
          source_url: recipeInput.source_url ?? null,
          source_platform: "other",
          image_url: recipeInput.image_url ?? null,
          ingredients: recipeInput.ingredients ?? [],
          steps: recipeInput.steps ?? [],
          cook_time_minutes: recipeInput.total_time_minutes ?? 25,
          servings: recipeInput.servings ?? 2,
          tags: recipeInput.cuisine ? [recipeInput.cuisine.toLowerCase(), "room-find"] : ["room-find"],
          meal_type: "dinner",
        };

    const { data: saved, error: saveErr } = await admin
      .from("recipes")
      .insert(insertRow)
      .select("id")
      .single();

    if (saveErr || !saved) {
      console.error("Room save_recipe error:", saveErr);
      return NextResponse.json({ error: "Could not save recipe." }, { status: 500 });
    }
    return NextResponse.json({ recipeId: saved.id, saved: true }, { status: 201 });
  }

  // All remaining actions require room membership
  if (!isMember) {
    return NextResponse.json({ error: "Join the room to participate." }, { status: 403 });
  }

  // 4. Send chat message
  if (action === "message") {
    const text = String(body.text ?? "").trim().slice(0, 1200);
    if (!text) return NextResponse.json({ error: "Write a message first." }, { status: 400 });
    const replyTo = sanitizeReply(body.replyTo);

    const { data: inserted, error } = await admin
      .from("cooks")
      .insert({
        user_id: user.id,
        crew_id: roomId,
        title: null,
        note: encodeRoomPayload({ kind: "text", text, replyTo, reactions: {} }),
        card_treatment: "room_msg",
        author_name: me.name,
        author_avatar: me.avatar,
      })
      .select("*")
      .single();

    if (error || !inserted) {
      return NextResponse.json({ error: "Could not send message." }, { status: 500 });
    }
    return NextResponse.json({ message: mapCookRowToMessage(inserted as Record<string, unknown>) }, { status: 201 });
  }

  // 5. Drop a recipe card inline into chat
  if (action === "drop_recipe") {
    const recipeId = typeof body.recipeId === "string" ? body.recipeId : "";
    const caption = String(body.text ?? "").trim().slice(0, 500);
    const replyTo = sanitizeReply(body.replyTo);

    let recipeCard: RoomRecipeCard | null = null;
    if (recipeId) {
      const { data: r } = await admin
        .from("recipes")
        .select("id, title, image_url, tags, meal_type, prep_time_minutes, cook_time_minutes, servings, source_url")
        .eq("id", recipeId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (r) {
        const totalTime =
          (Number(r.prep_time_minutes ?? 0) + Number(r.cook_time_minutes ?? 0)) || null;
        const tags = Array.isArray(r.tags) ? (r.tags as string[]) : [];
        recipeCard = {
          id: String(r.id),
          title: String(r.title),
          image_url: (r.image_url as string | null) ?? null,
          cuisine: tags[0] || (r.meal_type as string | null) || null,
          total_time_minutes: totalTime,
          servings: (r.servings as number | null) ?? null,
          source_url: (r.source_url as string | null) ?? null,
        };
      }
    }

    if (!recipeCard) {
      return NextResponse.json({ error: "Pick one of your saved recipes." }, { status: 400 });
    }

    const { data: inserted, error } = await admin
      .from("cooks")
      .insert({
        user_id: user.id,
        crew_id: roomId,
        title: recipeCard.title,
        note: encodeRoomPayload({
          kind: "recipe",
          text: caption,
          replyTo,
          recipe: recipeCard,
          reactions: {},
        }),
        photo_url: recipeCard.image_url,
        source_recipe_id: recipeCard.id,
        card_treatment: "room_recipe",
        author_name: me.name,
        author_avatar: me.avatar,
      })
      .select("*")
      .single();

    if (error || !inserted) {
      return NextResponse.json({ error: "Could not drop recipe." }, { status: 500 });
    }
    return NextResponse.json({ message: mapCookRowToMessage(inserted as Record<string, unknown>) }, { status: 201 });
  }

  // 6. Drop a Dinner Duel card into chat
  if (action === "drop_duel") {
    const token = String(body.token ?? "").trim();
    if (!token) return NextResponse.json({ error: "Missing duel token." }, { status: 400 });
    const text = String(body.text ?? "Can't decide what to eat — swipe this 15-sec Dinner Duel!").trim().slice(0, 300);
    const duel: RoomDuelCard = {
      token,
      creatorName: me.name,
      title: String(body.title ?? "15-Second Dinner Duel").slice(0, 80),
    };

    const { data: inserted, error } = await admin
      .from("cooks")
      .insert({
        user_id: user.id,
        crew_id: roomId,
        title: duel.title,
        note: encodeRoomPayload({ kind: "duel", text, duel, reactions: {} }),
        card_treatment: "room_duel",
        author_name: me.name,
        author_avatar: me.avatar,
      })
      .select("*")
      .single();

    if (error || !inserted) {
      return NextResponse.json({ error: "Could not drop duel." }, { status: 500 });
    }
    return NextResponse.json({ message: mapCookRowToMessage(inserted as Record<string, unknown>) }, { status: 201 });
  }

  // 7. Toggle emoji reaction on a message
  if (action === "react") {
    const messageId = String(body.messageId ?? "");
    const emoji = String(body.emoji ?? "");
    if (!messageId || !(ROOM_REACTIONS as readonly string[]).includes(emoji)) {
      return NextResponse.json({ error: "Invalid reaction." }, { status: 400 });
    }

    const { data: msgRow } = await admin
      .from("cooks")
      .select("id, crew_id, note")
      .eq("id", messageId)
      .eq("crew_id", roomId)
      .maybeSingle();

    if (!msgRow) return NextResponse.json({ error: "Message not found." }, { status: 404 });
    const decoded = decodeRoomPayload(msgRow.note as string | null);
    const reactions = { ...(decoded.reactions ?? {}) };
    const list = Array.isArray(reactions[emoji]) ? [...reactions[emoji]] : [];
    const idx = list.indexOf(user.id);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(user.id);

    if (list.length === 0) delete reactions[emoji];
    else reactions[emoji] = list;

    await admin
      .from("cooks")
      .update({ note: encodeRoomPayload({ ...decoded, reactions }) })
      .eq("id", messageId);

    return NextResponse.json({ reactions });
  }

  // 8. Pin / unpin dish on the compact "On the Table" strip
  if (action === "pin_dish") {
    const title = String(body.title ?? "").trim().slice(0, 90);
    if (!title) return NextResponse.json({ error: "Enter a dish name." }, { status: 400 });

    const dish: PinnedTableDish = {
      id: `dish_${Date.now().toString(36)}_${randomBytes(2).toString("hex")}`,
      userId: user.id,
      userName: me.name,
      title,
      recipeId: typeof body.recipeId === "string" ? body.recipeId : null,
      imageUrl: typeof body.imageUrl === "string" ? body.imageUrl : null,
      pinnedAt: new Date().toISOString(),
    };

    const nextDishes = [dish, ...meta.pinnedDishes].slice(0, 12);
    await saveRoomMeta(admin, roomId, crew.created_by as string, crew.name as string, (crew.emoji as string) || "🍳", {
      ...meta,
      pinnedDishes: nextDishes,
    });
    return NextResponse.json({ pinnedDishes: nextDishes });
  }

  if (action === "unpin_dish") {
    const dishId = String(body.dishId ?? "");
    const nextDishes = meta.pinnedDishes.filter((d) => d.id !== dishId);
    await saveRoomMeta(admin, roomId, crew.created_by as string, crew.name as string, (crew.emoji as string) || "🍳", {
      ...meta,
      pinnedDishes: nextDishes,
    });
    return NextResponse.json({ pinnedDishes: nextDishes });
  }

  if (action === "clear_table") {
    await saveRoomMeta(admin, roomId, crew.created_by as string, crew.name as string, (crew.emoji as string) || "🍳", {
      ...meta,
      pinnedDishes: [],
    });
    return NextResponse.json({ pinnedDishes: [] });
  }

  if (action === "update_topic") {
    const topic = String(body.topic ?? "").trim().slice(0, 140) || null;
    await saveRoomMeta(admin, roomId, crew.created_by as string, crew.name as string, (crew.emoji as string) || "🍳", {
      ...meta,
      pinnedTopic: topic,
    });
    return NextResponse.json({ pinnedTopic: topic });
  }

  return NextResponse.json({ error: "Unsupported room action." }, { status: 400 });
}

function sanitizeReply(raw: unknown): RoomReplyRef | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === "string" ? obj.id : "";
  const authorName = typeof obj.authorName === "string" ? obj.authorName.slice(0, 60) : "";
  const preview = typeof obj.preview === "string" ? obj.preview.slice(0, 140) : "";
  if (!id || !authorName) return null;
  return { id, authorName, preview };
}
