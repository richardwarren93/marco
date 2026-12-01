"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import useSWR from "swr";
import { apiFetcher, useRecipes } from "@/lib/hooks/use-data";
import { useToast } from "@/components/ui/Toast";
import { tap } from "@/lib/haptics";
import { PRESS, SPRING_SHEET } from "@/lib/motion";
import {
  ROOM_REACTIONS,
  formatRoomTime,
  type CookingRoomSummary,
  type RoomMember,
  type RoomMessage,
  type RoomRecipeCard,
  type RoomReplyRef,
} from "@/lib/rooms";
import {
  BUTTER,
  CREAM_WARM,
  DISPLAY,
  HAND,
  INK,
  INK_SOFT,
  LIME,
  MONO,
  PAPER,
  SURFACE,
  TOMATO,
} from "@/lib/theme";

const DISP = DISPLAY;
const SANS = "system-ui, -apple-system, sans-serif";

interface RoomDetailResponse {
  userId: string;
  room: CookingRoomSummary;
  members: RoomMember[];
  messages: RoomMessage[];
  savedTitles: string[];
}

const AVATAR_PALETTE = [BUTTER, LIME, "#FFD0DF", "#C9B8FF", "#FFE2B8", "#BFEAF5"];

function avatarColor(name: string) {
  const hash = name.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export default function RoomChatView({ roomId }: { roomId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const invite = searchParams?.get("invite") || "";
  const { showToast } = useToast();

  const endpoint = roomId
    ? `/api/rooms/${encodeURIComponent(roomId)}${invite ? `?invite=${encodeURIComponent(invite)}` : ""}`
    : null;

  const { data, error, isLoading, mutate } = useSWR<RoomDetailResponse>(
    endpoint,
    apiFetcher,
    {
      refreshInterval: 4500,
      revalidateOnFocus: true,
    }
  );

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<RoomReplyRef | null>(null);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [recipePickerOpen, setRecipePickerOpen] = useState(false);
  const [cookModalOpen, setCookModalOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [reactMenuFor, setReactMenuFor] = useState<string | null>(null);
  const [savingTitles, setSavingTitles] = useState<Record<string, boolean>>({});
  const [localSavedTitles, setLocalSavedTitles] = useState<Set<string>>(new Set());
  const [joining, setJoining] = useState(false);
  const [startingDuel, setStartingDuel] = useState(false);

  const streamRef = useRef<HTMLDivElement>(null);
  const prevCountRef = useRef<number>(0);

  const room = data?.room;
  const members = data?.members ?? [];
  const messages = useMemo(() => data?.messages ?? [], [data?.messages]);
  const myId = data?.userId ?? "";

  const savedSet = useMemo(() => {
    const s = new Set<string>(data?.savedTitles ?? []);
    for (const t of localSavedTitles) s.add(t);
    return s;
  }, [data?.savedTitles, localSavedTitles]);

  // Auto-scroll to newest message on initial load or when new messages arrive
  useEffect(() => {
    if (!streamRef.current) return;
    if (messages.length > prevCountRef.current) {
      streamRef.current.scrollTo({
        top: streamRef.current.scrollHeight,
        behavior: prevCountRef.current === 0 ? "auto" : "smooth",
      });
    }
    prevCountRef.current = messages.length;
  }, [messages.length]);

  async function postRoomAction(payload: Record<string, unknown>) {
    const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || "Action failed.");
    return json;
  }

  async function handleJoin() {
    setJoining(true);
    try {
      await postRoomAction({ action: "join", inviteCode: invite || undefined });
      tap("medium");
      await mutate();
      showToast(`Joined ${room?.emoji ?? "🍳"} ${room?.name ?? "room"}!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not join room.");
    } finally {
      setJoining(false);
    }
  }

  async function handleSendText(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setDraft("");
    const currentReply = replyTo;
    setReplyTo(null);
    setAttachMenuOpen(false);
    try {
      await postRoomAction({
        action: "message",
        text,
        replyTo: currentReply,
      });
      await mutate();
    } catch (err) {
      setDraft(text);
      showToast(err instanceof Error ? err.message : "Could not send.");
    } finally {
      setSending(false);
    }
  }

  async function handleSaveRecipe(recipe: RoomRecipeCard) {
    const key = recipe.title.trim().toLowerCase();
    if (savedSet.has(key) || savingTitles[key]) return;
    setSavingTitles((prev) => ({ ...prev, [key]: true }));
    try {
      await postRoomAction({ action: "save_recipe", recipe });
      tap("medium");
      setLocalSavedTitles((prev) => new Set(prev).add(key));
      showToast(`Saved "${recipe.title}" to your recipes!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save recipe.");
    } finally {
      setSavingTitles((prev) => ({ ...prev, [key]: false }));
    }
  }

  async function handlePinRecipe(recipe: RoomRecipeCard) {
    if (!room?.isMember) {
      showToast("Join the room first to pin what you're cooking!");
      return;
    }
    try {
      await postRoomAction({
        action: "pin_dish",
        title: recipe.title,
        recipeId: recipe.id,
        imageUrl: recipe.image_url,
      });
      tap();
      await mutate();
      showToast(`Pinned "${recipe.title}" to the room table!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not pin dish.");
    }
  }

  async function handleToggleReaction(messageId: string, emoji: string) {
    setReactMenuFor(null);
    if (!room?.isMember) {
      showToast("Join the room to react!");
      return;
    }
    tap();
    try {
      await postRoomAction({ action: "react", messageId, emoji });
      await mutate();
    } catch {
      // ignore transient error
    }
  }

  async function handleStartDuel() {
    if (startingDuel) return;
    setStartingDuel(true);
    setAttachMenuOpen(false);
    try {
      const duelRes = await fetch("/api/duel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create" }),
      });
      const duelJson = await duelRes.json();
      if (!duelRes.ok || !duelJson?.duel?.token) {
        throw new Error(duelJson?.error || "Could not create duel.");
      }
      await postRoomAction({
        action: "drop_duel",
        token: duelJson.duel.token,
        title: `${room?.name ?? "Room"} Dinner Duel`,
        text: "Can't decide what to eat — swipe this 15-sec Dinner Duel!",
      });
      tap("medium");
      await mutate();
      showToast("⚡ Dinner Duel dropped in the room!");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not start duel.");
    } finally {
      setStartingDuel(false);
    }
  }

  async function handleShareInvite() {
    if (!room) return;
    const url = `${window.location.origin}/potluck/${room.id}${
      room.inviteCode ? `?invite=${encodeURIComponent(room.inviteCode)}` : ""
    }`;
    const shareText = `Join ${room.emoji} ${room.name} on Marco — drop recipes & cook together!`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `${room.emoji} ${room.name}`, text: shareText, url });
        return;
      } catch {
        // user cancelled or unavailable -> fall back to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast("Invite link copied — send it to your friends!");
    } catch {
      showToast(`Invite code: ${room.inviteCode}`);
    }
  }

  async function handleLeaveRoom() {
    setMembersOpen(false);
    try {
      await postRoomAction({ action: "leave" });
      showToast("Left room.");
      router.push("/potluck");
    } catch {
      showToast("Could not leave room.");
    }
  }

  async function handleUnpinDish(dishId: string) {
    try {
      await postRoomAction({ action: "unpin_dish", dishId });
      await mutate();
    } catch {
      // ignore
    }
  }

  async function handleClearTable() {
    try {
      await postRoomAction({ action: "clear_table" });
      await mutate();
      showToast("Fresh tablecloth ready!");
    } catch {
      // ignore
    }
  }

  if (isLoading) {
    return (
      <div
        className="flex flex-col items-center justify-center"
        style={{ height: "100dvh", background: SURFACE, color: INK }}
      >
        <p style={{ fontFamily: HAND, fontSize: 18, color: INK_SOFT }}>opening room…</p>
      </div>
    );
  }

  if (error || !room) {
    return (
      <div
        className="flex flex-col items-center justify-center px-5 text-center"
        style={{ height: "100dvh", background: SURFACE, color: INK }}
      >
        <div
          style={{
            background: PAPER,
            border: `2.5px solid ${INK}`,
            borderRadius: 20,
            padding: "22px 20px",
            boxShadow: `4px 4px 0 ${INK}`,
            maxWidth: 340,
          }}
        >
          <div style={{ fontSize: 32 }}>🔒</div>
          <h1 style={{ fontFamily: DISP, fontWeight: 800, fontSize: 19, margin: "8px 0 4px" }}>
            Room unavailable
          </h1>
          <p style={{ fontFamily: SANS, fontSize: 13.5, color: INK_SOFT, margin: "0 0 14px" }}>
            This room may be private — ask a friend for their invite link, or explore open rooms.
          </p>
          <Link
            href="/potluck"
            className="inline-block"
            style={{
              background: TOMATO,
              color: PAPER,
              border: `2px solid ${INK}`,
              borderRadius: 99,
              padding: "9px 18px",
              fontFamily: DISP,
              fontWeight: 700,
              fontSize: 14,
              textDecoration: "none",
              boxShadow: `2px 2px 0 ${INK}`,
            }}
          >
            ← Back to Rooms
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        height: "100dvh",
        display: "flex",
        flexDirection: "column",
        background: SURFACE,
        backgroundImage: "radial-gradient(rgba(23,20,16,0.045) 1px, transparent 1px)",
        backgroundSize: "14px 14px",
        color: INK,
        overflow: "hidden",
      }}
    >
      {/* ── 1. Sticky Compact Room Header ───────────────────────────────── */}
      <header
        className="flex items-center gap-2 shrink-0"
        style={{
          padding: "calc(env(safe-area-inset-top, 0px) + 10px) 12px 10px",
          background: PAPER,
          borderBottom: `2px solid ${INK}`,
        }}
      >
        <button
          type="button"
          onClick={() => router.push("/potluck")}
          aria-label="Back to rooms"
          className="flex items-center justify-center shrink-0 active:scale-90 transition-transform"
          style={{
            width: 36,
            height: 36,
            borderRadius: 99,
            background: CREAM_WARM,
            border: `2px solid ${INK}`,
            color: INK,
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 19l-7-7 7-7" />
          </svg>
        </button>

        <div className="min-w-0 flex-1">
          <h1
            className="truncate"
            style={{
              fontFamily: DISP,
              fontWeight: 800,
              fontSize: 17.5,
              lineHeight: 1.15,
              color: INK,
              margin: 0,
            }}
          >
            {room.emoji} {room.name}
          </h1>
          <div
            className="flex items-center gap-1.5 truncate"
            style={{ fontFamily: MONO, fontSize: 10, color: INK_SOFT, marginTop: 1 }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: 99,
                background: "#16a34a",
                display: "inline-block",
              }}
            />
            <span>
              {room.memberCount} {room.memberCount === 1 ? "member" : "members"} ·{" "}
              {room.isPublic ? "public club" : "private room"}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleShareInvite}
          aria-label="Invite friends"
          className="shrink-0 active:scale-95 transition-transform"
          style={{
            background: LIME,
            color: INK,
            border: `2px solid ${INK}`,
            borderRadius: 99,
            padding: "6px 11px",
            fontFamily: DISP,
            fontWeight: 700,
            fontSize: 12,
            boxShadow: `1.5px 1.5px 0 ${INK}`,
          }}
        >
          Invite
        </button>

        <button
          type="button"
          onClick={() => setMembersOpen(true)}
          aria-label="Room info and members"
          className="flex items-center justify-center shrink-0 active:scale-90 transition-transform"
          style={{
            width: 34,
            height: 34,
            borderRadius: 99,
            background: CREAM_WARM,
            border: `2px solid ${INK}`,
            color: INK,
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        </button>
      </header>

      {/* ── 2. Compact "On the Table" Pinned Dishes / Topic Strip ───────── */}
      {(room.pinnedDishes.length > 0 || room.pinnedTopic) && (
        <div
          className="shrink-0"
          style={{
            background: "#FFFBF2",
            borderBottom: "1.5px solid rgba(23,20,16,0.12)",
            padding: "7px 12px",
          }}
        >
          {room.pinnedDishes.length > 0 ? (
            <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide">
              <span
                className="shrink-0"
                style={{
                  fontFamily: MONO,
                  fontSize: 9.5,
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: TOMATO,
                }}
              >
                🍽️ ON TABLE
              </span>
              {room.pinnedDishes.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center gap-1.5 shrink-0"
                  style={{
                    background: PAPER,
                    border: `1.5px solid ${INK}`,
                    borderRadius: 99,
                    padding: "3px 9px",
                    fontSize: 12,
                  }}
                >
                  <span style={{ fontFamily: DISP, fontWeight: 700, color: INK }}>{d.title}</span>
                  <span style={{ fontFamily: SANS, fontSize: 11, color: INK_SOFT }}>· {d.userName}</span>
                  {d.userId === myId && (
                    <button
                      type="button"
                      onClick={() => handleUnpinDish(d.id)}
                      aria-label={`Remove ${d.title}`}
                      style={{ background: "none", border: "none", color: INK_SOFT, fontSize: 11, padding: "0 0 0 2px" }}
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
              {room.isMember && (
                <button
                  type="button"
                  onClick={handleClearTable}
                  className="shrink-0"
                  style={{
                    fontFamily: MONO,
                    fontSize: 9.5,
                    color: INK_SOFT,
                    background: "none",
                    border: "none",
                    textDecoration: "underline",
                  }}
                >
                  clear
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="truncate" style={{ fontFamily: HAND, fontSize: 14.5, color: INK_SOFT }}>
                📌 {room.pinnedTopic}
              </div>
              {room.isMember && (
                <button
                  type="button"
                  onClick={() => setPinModalOpen(true)}
                  className="shrink-0"
                  style={{
                    fontFamily: MONO,
                    fontSize: 9.5,
                    fontWeight: 700,
                    color: TOMATO,
                    background: "none",
                    border: "none",
                    padding: 0,
                  }}
                >
                  + pin dish
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── 3. Chat Stream ──────────────────────────────────────────────── */}
      <div
        ref={streamRef}
        onClick={() => {
          if (reactMenuFor) setReactMenuFor(null);
          if (attachMenuOpen) setAttachMenuOpen(false);
        }}
        className="flex-1 overflow-y-auto px-3 py-3 space-y-3"
      >
        {messages.length === 0 && (
          <div className="text-center py-10">
            <div style={{ fontSize: 34 }}>{room.emoji}</div>
            <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 17, color: INK, marginTop: 6 }}>
              Welcome to {room.name}
            </div>
            <p style={{ fontFamily: HAND, fontSize: 15.5, color: INK_SOFT, marginTop: 4 }}>
              say hi or tap + to drop a recipe onto the table
            </p>
          </div>
        )}

        {messages.map((msg) => {
          if (msg.kind === "system") {
            return (
              <div key={msg.id} className="flex justify-center py-1">
                <span
                  style={{
                    fontFamily: HAND,
                    fontSize: 13.5,
                    color: INK_SOFT,
                    background: "rgba(251,247,238,0.85)",
                    border: "1px dashed rgba(23,20,16,0.22)",
                    borderRadius: 99,
                    padding: "4px 12px",
                  }}
                >
                  {msg.text}
                </span>
              </div>
            );
          }

          const reactionEntries = Object.entries(msg.reactions ?? {}).filter(([, users]) => users.length > 0);
          const isMine = msg.userId === myId;
          const recipeKey = msg.recipe ? msg.recipe.title.trim().toLowerCase() : "";
          const recipeAlreadySaved = recipeKey ? savedSet.has(recipeKey) : false;

          return (
            <div key={msg.id} className="group">
              {/* Inline curved reply connector (matching screenshot #3) */}
              {msg.replyTo && (
                <div className="flex items-center gap-1.5 pl-4 mb-0.5">
                  <div
                    style={{
                      width: 18,
                      height: 11,
                      borderLeft: "2px solid rgba(23,20,16,0.28)",
                      borderTop: "2px solid rgba(23,20,16,0.28)",
                      borderTopLeftRadius: 7,
                      marginTop: 5,
                    }}
                  />
                  <span
                    className="shrink-0 truncate"
                    style={{ fontFamily: DISP, fontWeight: 700, fontSize: 11.5, color: INK, maxWidth: 120 }}
                  >
                    {msg.replyTo.authorName}
                  </span>
                  <span
                    className="truncate"
                    style={{ fontFamily: SANS, fontSize: 11.5, color: INK_SOFT, maxWidth: 210 }}
                  >
                    {msg.replyTo.preview}
                  </span>
                </div>
              )}

              <div className="flex items-start gap-2.5">
                {/* Avatar */}
                <div
                  className="flex items-center justify-center shrink-0"
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 99,
                    background: msg.authorName === "Marco" ? TOMATO : avatarColor(msg.authorName),
                    color: msg.authorName === "Marco" ? PAPER : INK,
                    border: `2px solid ${INK}`,
                    fontFamily: DISP,
                    fontWeight: 800,
                    fontSize: 14,
                    marginTop: 1,
                  }}
                >
                  {msg.authorAvatar}
                </div>

                {/* Content column */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span
                      style={{
                        fontFamily: DISP,
                        fontWeight: 700,
                        fontSize: 13.5,
                        color: isMine ? TOMATO : INK,
                      }}
                    >
                      {msg.authorName}
                    </span>
                    <span style={{ fontFamily: MONO, fontSize: 10, color: INK_SOFT }}>
                      {formatRoomTime(msg.createdAt)}
                    </span>
                  </div>

                  {/* Message text */}
                  {msg.text && (
                    <p
                      style={{
                        fontFamily: SANS,
                        fontSize: 14.5,
                        lineHeight: 1.4,
                        color: INK,
                        margin: "2px 0 0",
                        whiteSpace: "pre-wrap",
                        wordBreak: "break-word",
                      }}
                    >
                      {msg.text}
                    </p>
                  )}

                  {/* ── Inline Recipe Card (`+ save` & `🍳 I'll cook it`) ── */}
                  {msg.kind === "recipe" && msg.recipe && (
                    <div
                      style={{
                        marginTop: 7,
                        background: PAPER,
                        border: `2px solid ${INK}`,
                        borderRadius: 16,
                        padding: 10,
                        boxShadow: `3px 3px 0 ${INK}`,
                        maxWidth: 320,
                      }}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="shrink-0 overflow-hidden flex items-center justify-center"
                          style={{
                            width: 64,
                            height: 64,
                            borderRadius: 12,
                            background: CREAM_WARM,
                            border: `1.5px solid ${INK}`,
                          }}
                        >
                          {msg.recipe.image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={msg.recipe.image_url}
                              alt={msg.recipe.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span style={{ fontSize: 26 }}>🍽️</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div
                            style={{
                              fontFamily: MONO,
                              fontSize: 9.5,
                              fontWeight: 700,
                              letterSpacing: "0.1em",
                              textTransform: "uppercase",
                              color: TOMATO,
                            }}
                          >
                            recipe
                            {msg.recipe.total_time_minutes ? ` · ${msg.recipe.total_time_minutes}m` : ""}
                          </div>
                          <div
                            className="line-clamp-2"
                            style={{
                              fontFamily: DISP,
                              fontWeight: 800,
                              fontSize: 15,
                              lineHeight: 1.2,
                              color: INK,
                              marginTop: 2,
                            }}
                          >
                            {msg.recipe.title}
                          </div>
                          {msg.recipe.cuisine && (
                            <div style={{ fontFamily: SANS, fontSize: 11.5, color: INK_SOFT, marginTop: 1 }}>
                              {msg.recipe.cuisine}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 mt-2.5">
                        <motion.button
                          type="button"
                          whileTap={PRESS}
                          disabled={recipeAlreadySaved || !!savingTitles[recipeKey]}
                          onClick={() => handleSaveRecipe(msg.recipe!)}
                          className="flex-1"
                          style={{
                            background: recipeAlreadySaved ? LIME : INK,
                            color: recipeAlreadySaved ? INK : PAPER,
                            border: `2px solid ${INK}`,
                            borderRadius: 99,
                            padding: "6px 10px",
                            fontFamily: DISP,
                            fontWeight: 700,
                            fontSize: 12.5,
                          }}
                        >
                          {savingTitles[recipeKey]
                            ? "Saving…"
                            : recipeAlreadySaved
                            ? "✓ Saved"
                            : "+ save recipe"}
                        </motion.button>
                        <motion.button
                          type="button"
                          whileTap={PRESS}
                          onClick={() => handlePinRecipe(msg.recipe!)}
                          style={{
                            background: CREAM_WARM,
                            color: INK,
                            border: `2px solid ${INK}`,
                            borderRadius: 99,
                            padding: "6px 10px",
                            fontFamily: DISP,
                            fontWeight: 700,
                            fontSize: 12,
                          }}
                        >
                          🍳 I&apos;ll cook it
                        </motion.button>
                      </div>
                    </div>
                  )}

                  {/* ── Inline Cook Photo Card ── */}
                  {msg.kind === "cook" && msg.photoUrl && (
                    <div
                      style={{
                        marginTop: 7,
                        background: PAPER,
                        border: `2px solid ${INK}`,
                        borderRadius: 16,
                        overflow: "hidden",
                        boxShadow: `3px 3px 0 ${INK}`,
                        maxWidth: 290,
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={msg.photoUrl}
                        alt={msg.text || "Cooked dish"}
                        className="w-full object-cover"
                        style={{ maxHeight: 230 }}
                      />
                    </div>
                  )}

                  {/* ── Inline Dinner Duel Card ── */}
                  {msg.kind === "duel" && msg.duel && (
                    <div
                      style={{
                        marginTop: 7,
                        background: BUTTER,
                        border: `2px solid ${INK}`,
                        borderRadius: 16,
                        padding: "11px 13px",
                        boxShadow: `3px 3px 0 ${INK}`,
                        maxWidth: 300,
                      }}
                    >
                      <div style={{ fontFamily: MONO, fontSize: 9.5, fontWeight: 700, letterSpacing: "0.1em", color: INK }}>
                        ⚡ 15-SECOND DINNER DUEL
                      </div>
                      <div style={{ fontFamily: DISP, fontWeight: 800, fontSize: 16, color: INK, marginTop: 2 }}>
                        {msg.duel.title || "Settle dinner fast"}
                      </div>
                      <Link
                        href={`/duel/${msg.duel.token}`}
                        className="inline-block mt-2 active:scale-95 transition-transform"
                        style={{
                          background: TOMATO,
                          color: PAPER,
                          border: `2px solid ${INK}`,
                          borderRadius: 99,
                          padding: "6px 14px",
                          fontFamily: DISP,
                          fontWeight: 700,
                          fontSize: 12.5,
                          textDecoration: "none",
                          boxShadow: `2px 2px 0 ${INK}`,
                        }}
                      >
                        Swipe &amp; vote →
                      </Link>
                    </div>
                  )}

                  {/* ── Reactions + Reply Row ── */}
                  <div className="flex items-center flex-wrap gap-1.5 mt-1.5 relative">
                    {reactionEntries.map(([em, users]) => {
                      const reacted = users.includes(myId);
                      return (
                        <button
                          key={em}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleReaction(msg.id, em);
                          }}
                          className="active:scale-90 transition-transform"
                          style={{
                            background: reacted ? LIME : PAPER,
                            border: `1.5px solid ${INK}`,
                            borderRadius: 99,
                            padding: "2px 7px",
                            fontSize: 12,
                            fontFamily: MONO,
                            fontWeight: 700,
                            color: INK,
                          }}
                        >
                          {em} {users.length}
                        </button>
                      );
                    })}

                    {room.isMember && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setReactMenuFor(reactMenuFor === msg.id ? null : msg.id);
                          }}
                          aria-label="React to message"
                          style={{
                            background: "transparent",
                            border: "1px solid rgba(23,20,16,0.16)",
                            borderRadius: 99,
                            padding: "1px 7px",
                            fontSize: 11,
                            color: INK_SOFT,
                          }}
                        >
                          +😊
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setReplyTo({
                              id: msg.id,
                              authorName: msg.authorName,
                              preview: msg.recipe ? `Recipe: ${msg.recipe.title}` : msg.text || "photo",
                            })
                          }
                          style={{
                            background: "transparent",
                            border: "none",
                            padding: "1px 4px",
                            fontFamily: MONO,
                            fontSize: 10.5,
                            color: INK_SOFT,
                          }}
                        >
                          reply
                        </button>
                      </>
                    )}

                    {reactMenuFor === msg.id && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1"
                        style={{
                          position: "absolute",
                          bottom: 26,
                          left: 0,
                          zIndex: 20,
                          background: PAPER,
                          border: `2px solid ${INK}`,
                          borderRadius: 99,
                          padding: "4px 8px",
                          boxShadow: `2.5px 2.5px 0 ${INK}`,
                        }}
                      >
                        {ROOM_REACTIONS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => handleToggleReaction(msg.id, em)}
                            className="active:scale-90 transition-transform"
                            style={{ background: "none", border: "none", fontSize: 17, padding: "2px 4px" }}
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── 4. Bottom Bar: Join Gate OR Live Chat Composer ─────────────── */}
      {!room.isMember ? (
        <div
          className="shrink-0 text-center"
          style={{
            background: PAPER,
            borderTop: `2px solid ${INK}`,
            padding: "12px 16px calc(env(safe-area-inset-bottom, 0px) + 14px)",
          }}
        >
          <div style={{ fontFamily: HAND, fontSize: 15, color: INK_SOFT, marginBottom: 8 }}>
            join to chat, react &amp; drop recipes here
          </div>
          <motion.button
            type="button"
            whileTap={PRESS}
            disabled={joining}
            onClick={handleJoin}
            className="w-full max-w-md"
            style={{
              background: TOMATO,
              color: PAPER,
              border: `2.5px solid ${INK}`,
              borderRadius: 99,
              padding: "12px 20px",
              fontFamily: DISP,
              fontWeight: 800,
              fontSize: 16,
              boxShadow: `3px 3px 0 ${INK}`,
            }}
          >
            {joining ? "Joining…" : `Join ${room.emoji} ${room.name}`}
          </motion.button>
        </div>
      ) : (
        <div
          className="shrink-0 relative"
          style={{
            background: PAPER,
            borderTop: `2px solid ${INK}`,
            padding: "8px 10px calc(env(safe-area-inset-bottom, 0px) + 10px)",
          }}
        >
          {/* Attachment action tray above composer */}
          {attachMenuOpen && (
            <div
              className="grid grid-cols-2 gap-2 mb-2.5"
              style={{
                background: CREAM_WARM,
                border: `2px solid ${INK}`,
                borderRadius: 16,
                padding: 8,
                boxShadow: `3px 3px 0 ${INK}`,
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setAttachMenuOpen(false);
                  setRecipePickerOpen(true);
                }}
                className="flex items-center gap-2 active:scale-95 transition-transform text-left"
                style={{
                  background: PAPER,
                  border: `1.5px solid ${INK}`,
                  borderRadius: 12,
                  padding: "9px 10px",
                }}
              >
                <span style={{ fontSize: 18 }}>📖</span>
                <div>
                  <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 13, color: INK }}>Drop recipe</div>
                  <div style={{ fontFamily: SANS, fontSize: 10.5, color: INK_SOFT }}>With + save card</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAttachMenuOpen(false);
                  setCookModalOpen(true);
                }}
                className="flex items-center gap-2 active:scale-95 transition-transform text-left"
                style={{
                  background: PAPER,
                  border: `1.5px solid ${INK}`,
                  borderRadius: 12,
                  padding: "9px 10px",
                }}
              >
                <span style={{ fontSize: 18 }}>📸</span>
                <div>
                  <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 13, color: INK }}>Cook photo</div>
                  <div style={{ fontFamily: SANS, fontSize: 10.5, color: INK_SOFT }}>Show what you made</div>
                </div>
              </button>

              <button
                type="button"
                disabled={startingDuel}
                onClick={handleStartDuel}
                className="flex items-center gap-2 active:scale-95 transition-transform text-left"
                style={{
                  background: BUTTER,
                  border: `1.5px solid ${INK}`,
                  borderRadius: 12,
                  padding: "9px 10px",
                }}
              >
                <span style={{ fontSize: 18 }}>⚡</span>
                <div>
                  <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 13, color: INK }}>
                    {startingDuel ? "Starting…" : "Dinner Duel"}
                  </div>
                  <div style={{ fontFamily: SANS, fontSize: 10.5, color: INK_SOFT }}>15-sec group vote</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAttachMenuOpen(false);
                  setPinModalOpen(true);
                }}
                className="flex items-center gap-2 active:scale-95 transition-transform text-left"
                style={{
                  background: PAPER,
                  border: `1.5px solid ${INK}`,
                  borderRadius: 12,
                  padding: "9px 10px",
                }}
              >
                <span style={{ fontSize: 18 }}>🍽️</span>
                <div>
                  <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 13, color: INK }}>Pin to table</div>
                  <div style={{ fontFamily: SANS, fontSize: 10.5, color: INK_SOFT }}>What you&apos;re making</div>
                </div>
              </button>
            </div>
          )}

          {/* Reply preview banner */}
          {replyTo && (
            <div
              className="flex items-center justify-between gap-2 mb-2 px-2.5 py-1.5"
              style={{
                background: CREAM_WARM,
                borderRadius: 10,
                borderLeft: `3px solid ${TOMATO}`,
              }}
            >
              <div className="min-w-0">
                <span style={{ fontFamily: DISP, fontWeight: 700, fontSize: 11.5, color: INK }}>
                  Replying to {replyTo.authorName}
                </span>
                <div className="truncate" style={{ fontFamily: SANS, fontSize: 11.5, color: INK_SOFT }}>
                  {replyTo.preview}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                aria-label="Cancel reply"
                style={{ background: "none", border: "none", color: INK_SOFT, fontWeight: 700, fontSize: 14 }}
              >
                ✕
              </button>
            </div>
          )}

          {/* Composer form */}
          <form onSubmit={handleSendText} className="flex items-center gap-2">
            <motion.button
              type="button"
              whileTap={PRESS}
              onClick={() => setAttachMenuOpen((v) => !v)}
              aria-label="Drop recipe, photo, or duel"
              className="flex items-center justify-center shrink-0"
              style={{
                width: 40,
                height: 40,
                borderRadius: 99,
                background: attachMenuOpen ? INK : LIME,
                color: attachMenuOpen ? PAPER : INK,
                border: `2px solid ${INK}`,
              }}
            >
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.7}
                strokeLinecap="round"
                style={{ transform: attachMenuOpen ? "rotate(45deg)" : "none", transition: "transform 0.15s" }}
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
            </motion.button>

            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Message ${room.name}...`}
              className="flex-1 min-w-0 outline-none"
              style={{
                background: "#fff",
                border: `2px solid ${INK}`,
                borderRadius: 99,
                padding: "9px 14px",
                fontFamily: SANS,
                fontSize: 15,
                color: INK,
              }}
            />

            <motion.button
              type="submit"
              whileTap={PRESS}
              disabled={sending || !draft.trim()}
              aria-label="Send message"
              className="flex items-center justify-center shrink-0"
              style={{
                width: 40,
                height: 40,
                borderRadius: 99,
                background: draft.trim() ? TOMATO : CREAM_WARM,
                color: draft.trim() ? PAPER : INK_SOFT,
                border: `2px solid ${INK}`,
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 19V5M5 12l7-7 7 7" />
              </svg>
            </motion.button>
          </form>
        </div>
      )}

      {/* ── Modals / Pickers ────────────────────────────────────────────── */}
      {recipePickerOpen && (
        <DropRecipeModal
          roomId={roomId}
          replyTo={replyTo}
          onClose={() => setRecipePickerOpen(false)}
          onDropped={async () => {
            setRecipePickerOpen(false);
            setReplyTo(null);
            await mutate();
            showToast("Recipe dropped in chat!");
          }}
        />
      )}

      {cookModalOpen && (
        <PostCookPhotoModal
          roomId={roomId}
          onClose={() => setCookModalOpen(false)}
          onPosted={async () => {
            setCookModalOpen(false);
            await mutate();
            showToast("📸 Cook photo shared!");
          }}
        />
      )}

      {pinModalOpen && (
        <PinDishModal
          onClose={() => setPinModalOpen(false)}
          onPin={async (title) => {
            await postRoomAction({ action: "pin_dish", title });
            setPinModalOpen(false);
            await mutate();
            showToast(`Pinned "${title}" to the table!`);
          }}
        />
      )}

      {membersOpen && (
        <MembersDrawer
          room={room}
          members={members}
          onClose={() => setMembersOpen(false)}
          onShareInvite={handleShareInvite}
          onLeave={handleLeaveRoom}
        />
      )}
    </div>
  );
}

/* ── Drop a Recipe Picker Modal ───────────────────────────────────────────── */
function DropRecipeModal({
  roomId,
  replyTo,
  onClose,
  onDropped,
}: {
  roomId: string;
  replyTo: RoomReplyRef | null;
  onClose: () => void;
  onDropped: () => void;
}) {
  const { data: recipes, isLoading } = useRecipes();
  const [search, setSearch] = useState("");
  const [caption, setCaption] = useState("");
  const [droppingId, setDroppingId] = useState<string | null>(null);
  const [err, setErr] = useState("");

  const filtered = useMemo(() => {
    const list = recipes ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list.slice(0, 30);
    return list.filter((r) => r.title.toLowerCase().includes(q)).slice(0, 30);
  }, [recipes, search]);

  async function drop(recipeId: string) {
    setDroppingId(recipeId);
    setErr("");
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "drop_recipe", recipeId, text: caption.trim(), replyTo }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not drop recipe.");
      onDropped();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not drop recipe.");
      setDroppingId(null);
    }
  }

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        background: "rgba(23,20,16,0.52)",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        padding: 12,
      }}
    >
      <motion.div
        initial={{ y: 36, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={SPRING_SHEET}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 460,
          maxHeight: "82dvh",
          display: "flex",
          flexDirection: "column",
          background: PAPER,
          border: `2.5px solid ${INK}`,
          borderRadius: 22,
          padding: 16,
          boxShadow: "0 18px 48px rgba(0,0,0,0.28)",
        }}
      >
        <div className="flex items-center justify-between mb-2.5">
          <h2 style={{ fontFamily: DISP, fontWeight: 800, fontSize: 19, color: INK, margin: 0 }}>
            📖 Drop a recipe
          </h2>
          <button type="button" onClick={onClose} style={{ width: 30, height: 30, borderRadius: 99, background: CREAM_WARM, border: `2px solid ${INK}`, fontWeight: 700 }}>
            ✕
          </button>
        </div>

        <input
          type="text"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Optional note (e.g. 'Making this tonight!')"
          className="w-full outline-none mb-2"
          style={{ background: "#fff", border: `2px solid ${INK}`, borderRadius: 12, padding: "8px 11px", fontFamily: SANS, fontSize: 14, color: INK }}
        />

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search your saved recipes..."
          className="w-full outline-none mb-2.5"
          style={{ background: CREAM_WARM, border: `1.5px solid ${INK}`, borderRadius: 12, padding: "8px 11px", fontFamily: SANS, fontSize: 14, color: INK }}
        />

        {err && <p style={{ fontSize: 12.5, color: TOMATO, marginBottom: 8 }}>{err}</p>}

        <div className="flex-1 overflow-y-auto space-y-2">
          {isLoading && <p style={{ fontFamily: HAND, color: INK_SOFT }}>loading your recipes…</p>}
          {!isLoading && filtered.length === 0 && (
            <p style={{ fontFamily: HAND, fontSize: 15, color: INK_SOFT, textAlign: "center", padding: "18px 0" }}>
              No saved recipes yet — save one from Home or Recipes first!
            </p>
          )}
          {filtered.map((r) => (
            <button
              key={r.id}
              type="button"
              disabled={!!droppingId}
              onClick={() => drop(r.id)}
              className="w-full flex items-center gap-2.5 text-left active:scale-[0.99] transition-transform"
              style={{
                background: "#fff",
                border: `2px solid ${INK}`,
                borderRadius: 13,
                padding: 8,
              }}
            >
              <div
                className="shrink-0 overflow-hidden flex items-center justify-center"
                style={{ width: 44, height: 44, borderRadius: 9, background: CREAM_WARM, border: `1.5px solid ${INK}` }}
              >
                {r.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.image_url} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span>🍽️</span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate" style={{ fontFamily: DISP, fontWeight: 700, fontSize: 14.5, color: INK }}>
                  {r.title}
                </div>
                <div style={{ fontFamily: MONO, fontSize: 10, color: INK_SOFT }}>
                  {r.tags?.[0] || r.meal_type || "Saved recipe"}
                </div>
              </div>
              <span
                style={{
                  background: LIME,
                  color: INK,
                  border: `1.5px solid ${INK}`,
                  borderRadius: 99,
                  padding: "4px 10px",
                  fontFamily: DISP,
                  fontWeight: 700,
                  fontSize: 12,
                }}
              >
                {droppingId === r.id ? "…" : "Drop"}
              </span>
            </button>
          ))}
        </div>
      </motion.div>
    </div>,
    document.body
  );
}

/* ── Post Cook Photo Modal ────────────────────────────────────────────────── */
function PostCookPhotoModal({
  roomId,
  onClose,
  onPosted,
}: {
  roomId: string;
  onClose: () => void;
  onPosted: () => void;
}) {
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file && !title.trim()) {
      setErr("Attach a photo or enter what you cooked.");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      const form = new FormData();
      form.append("title", title.trim());
      form.append("caption", caption.trim());
      if (file) form.append("photo", file);
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}`, {
        method: "POST",
        body: form,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not post photo.");
      onPosted();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Could not post photo.");
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        background: "rgba(23,20,16,0.52)",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        padding: 12,
      }}
    >
      <motion.form
        initial={{ y: 36, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={SPRING_SHEET}
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        style={{
          width: "100%",
          maxWidth: 440,
          background: PAPER,
          border: `2.5px solid ${INK}`,
          borderRadius: 22,
          padding: 16,
          boxShadow: "0 18px 48px rgba(0,0,0,0.28)",
        }}
      >
        <div className="flex items-center justify-between mb-3">
          <h2 style={{ fontFamily: DISP, fontWeight: 800, fontSize: 19, color: INK, margin: 0 }}>
            📸 Share what you cooked
          </h2>
          <button type="button" onClick={onClose} style={{ width: 30, height: 30, borderRadius: 99, background: CREAM_WARM, border: `2px solid ${INK}`, fontWeight: 700 }}>
            ✕
          </button>
        </div>

        <label
          className="block cursor-pointer mb-3 overflow-hidden"
          style={{
            background: CREAM_WARM,
            border: `2px dashed ${INK}`,
            borderRadius: 14,
            padding: preview ? 0 : "22px 14px",
            textAlign: "center",
          }}
        >
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              if (preview) URL.revokeObjectURL(preview);
              setFile(f);
              setPreview(f ? URL.createObjectURL(f) : null);
            }}
          />
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Preview" className="w-full object-cover" style={{ maxHeight: 200 }} />
          ) : (
            <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 14.5, color: INK }}>
              📷 Tap to pick a dish photo
            </div>
          )}
        </label>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Dish name (e.g. Spicy Vodka Rigatoni)"
          className="w-full outline-none mb-2"
          style={{ background: "#fff", border: `2px solid ${INK}`, borderRadius: 12, padding: "9px 12px", fontFamily: SANS, fontSize: 14.5, color: INK }}
        />

        <input
          type="text"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Quick note (e.g. 'Added extra Calabrian chili!')"
          className="w-full outline-none mb-3"
          style={{ background: "#fff", border: `2px solid ${INK}`, borderRadius: 12, padding: "9px 12px", fontFamily: SANS, fontSize: 14, color: INK }}
        />

        {err && <p style={{ fontSize: 12.5, color: TOMATO, marginBottom: 8 }}>{err}</p>}

        <button
          type="submit"
          disabled={busy}
          className="w-full"
          style={{
            background: TOMATO,
            color: PAPER,
            border: `2px solid ${INK}`,
            borderRadius: 14,
            padding: "11px 16px",
            fontFamily: DISP,
            fontWeight: 800,
            fontSize: 15.5,
            boxShadow: `3px 3px 0 ${INK}`,
          }}
        >
          {busy ? "Sharing…" : "Post to room"}
        </button>
      </motion.form>
    </div>,
    document.body
  );
}

/* ── Pin Dish to Table Modal ──────────────────────────────────────────────── */
function PinDishModal({
  onClose,
  onPin,
}: {
  onClose: () => void;
  onPin: (title: string) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    try {
      await onPin(title.trim());
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        background: "rgba(23,20,16,0.52)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <motion.form
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        style={{
          width: "100%",
          maxWidth: 380,
          background: PAPER,
          border: `2.5px solid ${INK}`,
          borderRadius: 20,
          padding: 16,
          boxShadow: `4px 4px 0 ${INK}`,
        }}
      >
        <h2 style={{ fontFamily: DISP, fontWeight: 800, fontSize: 18, color: INK, margin: "0 0 8px" }}>
          🍽️ What are you making?
        </h2>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Garlic bread, Crispy rice salad..."
          className="w-full outline-none mb-3"
          style={{ background: "#fff", border: `2px solid ${INK}`, borderRadius: 12, padding: "9px 12px", fontFamily: SANS, fontSize: 15, color: INK }}
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1"
            style={{ background: CREAM_WARM, border: `2px solid ${INK}`, borderRadius: 12, padding: "9px 12px", fontFamily: DISP, fontWeight: 700, fontSize: 14, color: INK }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !title.trim()}
            className="flex-1"
            style={{ background: LIME, border: `2px solid ${INK}`, borderRadius: 12, padding: "9px 12px", fontFamily: DISP, fontWeight: 700, fontSize: 14, color: INK, boxShadow: `2px 2px 0 ${INK}` }}
          >
            {busy ? "Pinning…" : "Pin to table"}
          </button>
        </div>
      </motion.form>
    </div>,
    document.body
  );
}

/* ── Members & Room Settings Drawer ───────────────────────────────────────── */
function MembersDrawer({
  room,
  members,
  onClose,
  onShareInvite,
  onLeave,
}: {
  room: CookingRoomSummary;
  members: RoomMember[];
  onClose: () => void;
  onShareInvite: () => void;
  onLeave: () => void;
}) {
  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        background: "rgba(23,20,16,0.52)",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        padding: 12,
      }}
    >
      <motion.div
        initial={{ y: 36, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={SPRING_SHEET}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 440,
          maxHeight: "75dvh",
          overflowY: "auto",
          background: PAPER,
          border: `2.5px solid ${INK}`,
          borderRadius: 22,
          padding: 18,
          boxShadow: "0 18px 48px rgba(0,0,0,0.28)",
        }}
      >
        <div className="flex items-start justify-between mb-2">
          <div>
            <h2 style={{ fontFamily: DISP, fontWeight: 800, fontSize: 20, color: INK, margin: 0 }}>
              {room.emoji} {room.name}
            </h2>
            <p style={{ fontFamily: SANS, fontSize: 13, color: INK_SOFT, margin: "3px 0 0" }}>
              {room.description}
            </p>
          </div>
          <button type="button" onClick={onClose} style={{ width: 30, height: 30, borderRadius: 99, background: CREAM_WARM, border: `2px solid ${INK}`, fontWeight: 700 }}>
            ✕
          </button>
        </div>

        <button
          type="button"
          onClick={onShareInvite}
          className="w-full my-3"
          style={{
            background: LIME,
            color: INK,
            border: `2px solid ${INK}`,
            borderRadius: 13,
            padding: "10px 14px",
            fontFamily: DISP,
            fontWeight: 800,
            fontSize: 14.5,
            boxShadow: `2.5px 2.5px 0 ${INK}`,
          }}
        >
          🔗 Copy Invite Link
        </button>

        <div style={{ fontFamily: MONO, fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", color: INK_SOFT, marginBottom: 8 }}>
          MEMBERS ({members.length})
        </div>
        <div className="space-y-2 mb-4">
          {members.map((m) => (
            <div
              key={m.id}
              className="flex items-center gap-2.5"
              style={{
                background: "#fff",
                border: `1.5px solid rgba(23,20,16,0.16)`,
                borderRadius: 12,
                padding: "7px 10px",
              }}
            >
              <div
                className="flex items-center justify-center shrink-0"
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 99,
                  background: avatarColor(m.name),
                  border: `1.5px solid ${INK}`,
                  fontFamily: DISP,
                  fontWeight: 800,
                  fontSize: 13,
                }}
              >
                {m.avatar}
              </div>
              <span style={{ fontFamily: DISP, fontWeight: 700, fontSize: 14, color: INK }}>
                {m.name} {m.isYou ? "(you)" : ""}
              </span>
            </div>
          ))}
        </div>

        {room.isMember && (
          <button
            type="button"
            onClick={onLeave}
            className="w-full"
            style={{
              background: "transparent",
              color: TOMATO,
              border: `1.5px solid ${TOMATO}`,
              borderRadius: 12,
              padding: "9px 12px",
              fontFamily: DISP,
              fontWeight: 700,
              fontSize: 13.5,
            }}
          >
            Leave room
          </button>
        )}
      </motion.div>
    </div>,
    document.body
  );
}
