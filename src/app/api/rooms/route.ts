import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  ROOM_COVER_PRESETS,
  encodeRoomPayload,
  type RoomMetaPayload,
} from "@/lib/rooms";
import { getUserIdentity, listRoomsForUser, saveRoomMeta } from "@/lib/rooms-server";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  try {
    const data = await listRoomsForUser(user.id);
    return NextResponse.json(
      { userId: user.id, ...data },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("GET /api/rooms error:", err);
    return NextResponse.json({ error: "Could not load rooms." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  try {
    const body = await request.json().catch(() => ({}));
    const name = String(body.name ?? "").trim().slice(0, 60);
    if (name.length < 2) {
      return NextResponse.json({ error: "Give your room a name (at least 2 characters)." }, { status: 400 });
    }
    const emoji = String(body.emoji ?? "🍳").trim().slice(0, 8) || "🍳";
    const description = String(body.description ?? "").trim().slice(0, 220);
    const isPublic = body.isPublic === true;
    const rawTags: unknown[] = Array.isArray(body.tags) ? body.tags : [];
    const tags = rawTags
      .map((t) => String(t).trim().toLowerCase().replace(/^#/, "").replace(/[^a-z0-9-]/g, ""))
      .filter(Boolean)
      .slice(0, 4);
    const coverImage =
      typeof body.coverImage === "string" && body.coverImage.trim()
        ? body.coverImage.trim()
        : ROOM_COVER_PRESETS[Math.floor(Math.random() * ROOM_COVER_PRESETS.length)];

    const admin = createAdminClient();
    const me = await getUserIdentity(admin, user.id, user.email);

    const { data: crew, error: crewErr } = await admin
      .from("crews")
      .insert({
        name,
        emoji,
        created_by: user.id,
      })
      .select("id, name, emoji, invite_code, created_at")
      .single();

    if (crewErr || !crew) {
      console.error("Create room crew error:", crewErr);
      return NextResponse.json({ error: "Could not create room." }, { status: 500 });
    }

    const roomId = crew.id as string;
    const meta: RoomMetaPayload = {
      isPublic,
      isCurated: false,
      description:
        description ||
        (isPublic
          ? "Open cooking club — drop recipes, share dishes & chat."
          : "Private kitchen room — drop recipes, plan meals & share what you're cooking."),
      tags,
      coverImage,
      pinnedTopic: null,
      pinnedDishes: [],
    };

    await Promise.all([
      admin.from("crew_members").insert({
        crew_id: roomId,
        user_id: user.id,
        role: "owner",
        display_name: me.name,
        avatar: me.avatar,
      }),
      saveRoomMeta(admin, roomId, user.id, name, emoji, meta),
      admin.from("cooks").insert({
        user_id: user.id,
        crew_id: roomId,
        title: null,
        note: encodeRoomPayload({
          kind: "system",
          text: `${me.name} opened ${emoji} ${name}. Drop a recipe or say hi!`,
        }),
        card_treatment: "room_msg",
        author_name: me.name,
        author_avatar: me.avatar,
      }),
    ]);

    return NextResponse.json(
      {
        room: {
          id: roomId,
          name,
          emoji,
          inviteCode: crew.invite_code,
          isPublic,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/rooms error:", err);
    return NextResponse.json({ error: "Could not create room." }, { status: 500 });
  }
}
