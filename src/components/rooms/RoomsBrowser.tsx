"use client";

import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import useSWR from "swr";
import { apiFetcher } from "@/lib/hooks/use-data";
import { useToast } from "@/components/ui/Toast";
import { PRESS, SPRING_SHEET } from "@/lib/motion";
import {
  ROOM_FILTER_TAGS,
  formatRoomTime,
  type CookingRoomSummary,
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
  TOMATO,
} from "@/lib/theme";

const DISP = DISPLAY;
const SANS = "system-ui, -apple-system, sans-serif";
const EMOJI_CHOICES = ["🍳", "🍝", "🌮", "🌶️", "🍰", "🥗", "🍲", "🥂", "🔥", "🍕"];

interface RoomsListResponse {
  userId: string;
  myRooms: CookingRoomSummary[];
  exploreRooms: CookingRoomSummary[];
}

export default function RoomsBrowser({ embedded = false }: { embedded?: boolean }) {
  const router = useRouter();
  const { showToast } = useToast();
  const { data, error, isLoading, mutate } = useSWR<RoomsListResponse>(
    "/api/rooms",
    apiFetcher,
    { revalidateOnFocus: true }
  );

  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const myRooms = useMemo(() => data?.myRooms ?? [], [data?.myRooms]);
  const exploreRooms = useMemo(() => data?.exploreRooms ?? [], [data?.exploreRooms]);

  const q = query.trim().toLowerCase();

  const filteredMyRooms = useMemo(() => {
    if (!q) return myRooms;
    return myRooms.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [myRooms, q]);

  const filteredExplore = useMemo(() => {
    return exploreRooms.filter((r) => {
      const matchTag =
        activeTag === "all" ||
        r.tags.some((t) => t.toLowerCase() === activeTag) ||
        r.name.toLowerCase().includes(activeTag);
      if (!matchTag) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [exploreRooms, activeTag, q]);

  const featuredRoom = !q && activeTag === "all" ? filteredExplore[0] ?? null : null;
  const gridRooms = featuredRoom
    ? filteredExplore.filter((r) => r.id !== featuredRoom.id)
    : filteredExplore;

  async function quickJoin(room: CookingRoomSummary, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (room.isMember) {
      router.push(`/potluck/${room.id}`);
      return;
    }
    setJoiningId(room.id);
    try {
      const res = await fetch(`/api/rooms/${room.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "join" }),
      });
      if (!res.ok) throw new Error("Could not join room");
      await mutate();
      showToast(`Joined ${room.emoji} ${room.name}!`);
      router.push(`/potluck/${room.id}`);
    } catch {
      showToast("Couldn't join right now — try opening the room.");
    } finally {
      setJoiningId(null);
    }
  }

  return (
    <div style={{ paddingTop: embedded ? 12 : 4 }}>
      {/* ── Search Bar + Create Room `+` Button ─────────────────────────── */}
      <div className="flex items-center gap-2.5">
        <div
          className="flex flex-1 items-center gap-2 min-w-0"
          style={{
            background: PAPER,
            border: `2px solid ${INK}`,
            borderRadius: 99,
            padding: "9px 14px",
            boxShadow: `2px 2px 0 ${INK}`,
          }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke={INK_SOFT}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="shrink-0"
            aria-hidden
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="find a cooking room..."
            aria-label="Find a cooking room"
            className="w-full min-w-0 bg-transparent outline-none"
            style={{ fontFamily: SANS, fontSize: 14, color: INK }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              style={{
                background: "none",
                border: "none",
                color: INK_SOFT,
                fontSize: 14,
                fontWeight: 700,
                padding: "0 2px",
              }}
            >
              ✕
            </button>
          )}
        </div>

        <motion.button
          type="button"
          whileTap={PRESS}
          onClick={() => setCreateOpen(true)}
          aria-label="Create a new cooking room"
          className="flex items-center justify-center shrink-0"
          style={{
            width: 44,
            height: 44,
            borderRadius: 99,
            background: TOMATO,
            color: PAPER,
            border: `2.5px solid ${INK}`,
            boxShadow: `2.5px 2.5px 0 ${INK}`,
          }}
        >
          <svg
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.8}
            strokeLinecap="round"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        </motion.button>
      </div>

      {/* ── Error state ─────────────────────────────────────────────────── */}
      {error && (
        <div
          role="alert"
          style={{
            marginTop: 14,
            background: PAPER,
            border: `2px solid ${INK}`,
            borderRadius: 16,
            padding: 14,
            boxShadow: `2px 2px 0 ${INK}`,
          }}
        >
          <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 15, color: INK }}>
            Could not load rooms
          </div>
          <button
            type="button"
            onClick={() => mutate()}
            style={{
              marginTop: 6,
              fontFamily: HAND,
              fontSize: 15,
              color: TOMATO,
              background: "none",
              border: "none",
              padding: 0,
            }}
          >
            try again
          </button>
        </div>
      )}

      {/* ── Loading skeleton ────────────────────────────────────────────── */}
      {isLoading && (
        <div className="mt-4 space-y-3">
          <div className="h-44 rounded-2xl skeleton-warm" />
          <div className="grid grid-cols-2 gap-3">
            <div className="h-44 rounded-2xl skeleton-warm" />
            <div className="h-44 rounded-2xl skeleton-warm" />
          </div>
        </div>
      )}

      {/* ── Your Rooms (joined + private friend rooms) ──────────────────── */}
      {!isLoading && filteredMyRooms.length > 0 && (
        <section style={{ marginTop: 18 }}>
          <div className="flex items-center justify-between mb-2">
            <h2
              style={{
                fontFamily: MONO,
                fontSize: 10.5,
                fontWeight: 700,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: INK_SOFT,
                margin: 0,
              }}
            >
              YOUR ROOMS ({filteredMyRooms.length})
            </h2>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              style={{
                fontFamily: HAND,
                fontSize: 14.5,
                color: TOMATO,
                background: "none",
                border: "none",
                padding: 0,
              }}
            >
              + new private room
            </button>
          </div>

          <div className="space-y-2">
            {filteredMyRooms.map((room) => (
              <Link
                key={room.id}
                href={`/potluck/${room.id}`}
                className="flex items-center gap-3 active:scale-[0.99] transition-transform"
                style={{
                  background: PAPER,
                  border: `2px solid ${INK}`,
                  borderRadius: 16,
                  padding: "10px 12px",
                  boxShadow: `2.5px 2.5px 0 ${INK}`,
                  textDecoration: "none",
                  color: INK,
                }}
              >
                <div
                  className="relative flex items-center justify-center shrink-0 overflow-hidden"
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 13,
                    background: CREAM_WARM,
                    border: `2px solid ${INK}`,
                  }}
                >
                  {room.coverImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={room.coverImage}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span style={{ fontSize: 22 }}>{room.emoji}</span>
                  )}
                  <span
                    aria-hidden
                    style={{
                      position: "absolute",
                      bottom: -2,
                      right: -2,
                      background: PAPER,
                      border: `1.5px solid ${INK}`,
                      borderRadius: 99,
                      fontSize: 11,
                      lineHeight: 1,
                      padding: "2px 3px",
                    }}
                  >
                    {room.emoji}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="truncate"
                      style={{ fontFamily: DISP, fontWeight: 700, fontSize: 15, color: INK }}
                    >
                      {room.name}
                    </span>
                    {!room.isPublic && (
                      <span
                        style={{
                          fontFamily: MONO,
                          fontSize: 9,
                          fontWeight: 700,
                          textTransform: "uppercase",
                          background: BUTTER,
                          color: INK,
                          border: `1.5px solid ${INK}`,
                          borderRadius: 99,
                          padding: "1px 6px",
                        }}
                      >
                        private
                      </span>
                    )}
                  </div>
                  <div
                    className="truncate"
                    style={{ fontFamily: SANS, fontSize: 12.5, color: INK_SOFT, marginTop: 1 }}
                  >
                    {room.lastMessage
                      ? `${room.lastMessage.authorName}: ${room.lastMessage.preview}`
                      : room.description}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  {room.lastMessage && (
                    <div style={{ fontFamily: MONO, fontSize: 10, color: INK_SOFT }}>
                      {formatRoomTime(room.lastMessage.createdAt)}
                    </div>
                  )}
                  <div
                    style={{
                      fontFamily: MONO,
                      fontSize: 10,
                      fontWeight: 700,
                      color: INK,
                      marginTop: 2,
                    }}
                  >
                    {room.memberCount} {room.memberCount === 1 ? "chef" : "chefs"}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ── Featured Live Hero Room Card ────────────────────────────────── */}
      {!isLoading && featuredRoom && (
        <Link
          href={`/potluck/${featuredRoom.id}`}
          className="block relative overflow-hidden active:scale-[0.99] transition-transform"
          style={{
            marginTop: 16,
            height: 178,
            borderRadius: 20,
            border: `2.5px solid ${INK}`,
            boxShadow: `4px 4px 0 ${INK}`,
            textDecoration: "none",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={featuredRoom.coverImage}
            alt={featuredRoom.name}
            className="w-full h-full object-cover"
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(180deg, rgba(23,20,16,0.18) 0%, rgba(23,20,16,0.32) 45%, rgba(23,20,16,0.86) 100%)",
            }}
          />

          {/* Top badges */}
          <div
            className="flex items-center justify-between"
            style={{ position: "absolute", top: 12, left: 12, right: 12 }}
          >
            <span
              style={{
                fontFamily: MONO,
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                background: "rgba(23,20,16,0.72)",
                color: PAPER,
                padding: "4px 9px",
                borderRadius: 99,
                backdropFilter: "blur(4px)",
              }}
            >
              FEATURED CLUB
            </span>
            <span
              className="flex items-center gap-1.5"
              style={{
                fontFamily: MONO,
                fontSize: 10,
                fontWeight: 700,
                background: LIME,
                color: INK,
                border: `1.5px solid ${INK}`,
                padding: "3px 10px",
                borderRadius: 99,
              }}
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
              live now
            </span>
          </div>

          {/* Bottom title & CTA */}
          <div
            className="flex items-end justify-between gap-2"
            style={{ position: "absolute", bottom: 13, left: 14, right: 14 }}
          >
            <div className="min-w-0">
              <div
                className="truncate"
                style={{
                  fontFamily: DISP,
                  fontWeight: 800,
                  fontSize: 22,
                  lineHeight: 1.1,
                  color: PAPER,
                  textShadow: "0 1px 6px rgba(0,0,0,0.45)",
                }}
              >
                {featuredRoom.emoji} {featuredRoom.name}
              </div>
              <div
                className="truncate"
                style={{
                  fontFamily: SANS,
                  fontSize: 12.5,
                  color: "rgba(251,247,238,0.88)",
                  marginTop: 3,
                }}
              >
                {featuredRoom.description}
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => quickJoin(featuredRoom, e)}
              disabled={joiningId === featuredRoom.id}
              className="shrink-0 active:scale-95 transition-transform"
              style={{
                background: featuredRoom.isMember ? PAPER : TOMATO,
                color: featuredRoom.isMember ? INK : PAPER,
                border: `2px solid ${INK}`,
                borderRadius: 99,
                padding: "7px 14px",
                fontFamily: DISP,
                fontWeight: 700,
                fontSize: 13,
                boxShadow: `2px 2px 0 ${INK}`,
              }}
            >
              {joiningId === featuredRoom.id
                ? "Joining..."
                : featuredRoom.isMember
                ? "Open →"
                : "Join"}
            </button>
          </div>
        </Link>
      )}

      {/* ── Explore Public Cooking Clubs ────────────────────────────────── */}
      {!isLoading && (
        <section style={{ marginTop: 20 }}>
          <div className="flex items-center justify-between mb-2">
            <h2
              style={{
                fontFamily: DISP,
                fontWeight: 800,
                fontSize: 19,
                color: INK,
                margin: 0,
              }}
            >
              Explore rooms
            </h2>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              style={{
                fontFamily: MONO,
                fontSize: 10.5,
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                color: TOMATO,
                background: "none",
                border: "none",
                padding: 0,
              }}
            >
              + start a room
            </button>
          </div>

          {/* Hashtag filter pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide pb-1">
            {ROOM_FILTER_TAGS.map((tag) => {
              const on = activeTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setActiveTag(tag)}
                  className="shrink-0 active:scale-95 transition-transform"
                  style={{
                    fontFamily: MONO,
                    fontSize: 11,
                    fontWeight: 700,
                    background: on ? INK : PAPER,
                    color: on ? PAPER : INK,
                    border: `2px solid ${INK}`,
                    borderRadius: 99,
                    padding: "5px 11px",
                  }}
                >
                  {tag === "all" ? "all" : `#${tag}`}
                </button>
              );
            })}
          </div>

          {/* 2-Column Visual Room Grid */}
          {gridRooms.length === 0 ? (
            <div
              style={{
                marginTop: 14,
                background: PAPER,
                border: `2px dashed rgba(23,20,16,0.28)`,
                borderRadius: 18,
                padding: "24px 16px",
                textAlign: "center",
              }}
            >
              <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 16, color: INK }}>
                No rooms match &ldquo;{query || `#${activeTag}`}&rdquo;
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="mt-3 active:scale-95 transition-transform"
                style={{
                  background: LIME,
                  color: INK,
                  border: `2px solid ${INK}`,
                  borderRadius: 99,
                  padding: "8px 16px",
                  fontFamily: DISP,
                  fontWeight: 700,
                  fontSize: 13.5,
                  boxShadow: `2px 2px 0 ${INK}`,
                }}
              >
                + Start this room
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 mt-3">
              {gridRooms.map((room) => (
                <Link
                  key={room.id}
                  href={`/potluck/${room.id}`}
                  className="relative overflow-hidden flex flex-col justify-end active:scale-[0.98] transition-transform"
                  style={{
                    aspectRatio: "4 / 4.6",
                    borderRadius: 18,
                    border: `2.5px solid ${INK}`,
                    boxShadow: `3px 3px 0 ${INK}`,
                    textDecoration: "none",
                    background: CREAM_WARM,
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={room.coverImage}
                    alt={room.name}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      background:
                        "linear-gradient(180deg, rgba(23,20,16,0.08) 0%, rgba(23,20,16,0.28) 45%, rgba(23,20,16,0.88) 100%)",
                    }}
                  />

                  {/* Top-right Join/Joined chip */}
                  <button
                    type="button"
                    onClick={(e) => quickJoin(room, e)}
                    disabled={joiningId === room.id}
                    style={{
                      position: "absolute",
                      top: 9,
                      right: 9,
                      background: room.isMember ? LIME : PAPER,
                      color: INK,
                      border: `1.5px solid ${INK}`,
                      borderRadius: 99,
                      padding: "3px 9px",
                      fontFamily: DISP,
                      fontWeight: 700,
                      fontSize: 11,
                      boxShadow: `1.5px 1.5px 0 ${INK}`,
                    }}
                  >
                    {joiningId === room.id ? "…" : room.isMember ? "Joined ✓" : "+ Join"}
                  </button>

                  {/* Bottom metadata */}
                  <div className="relative p-2.5">
                    <div
                      className="line-clamp-2"
                      style={{
                        fontFamily: DISP,
                        fontWeight: 800,
                        fontSize: 15.5,
                        lineHeight: 1.15,
                        color: PAPER,
                        textShadow: "0 1px 4px rgba(0,0,0,0.4)",
                      }}
                    >
                      {room.emoji} {room.name}
                    </div>
                    <div
                      className="flex items-center gap-1.5 mt-1"
                      style={{
                        fontFamily: MONO,
                        fontSize: 10,
                        color: "rgba(251,247,238,0.85)",
                      }}
                    >
                      <span
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: 99,
                          background: LIME,
                          display: "inline-block",
                        }}
                      />
                      <span>
                        {room.memberCount} {room.memberCount === 1 ? "member" : "members"}
                      </span>
                    </div>
                    {room.tags.length > 0 && (
                      <div
                        className="truncate mt-1"
                        style={{
                          fontFamily: MONO,
                          fontSize: 9.5,
                          color: "rgba(251,247,238,0.75)",
                        }}
                      >
                        {room.tags.slice(0, 2).map((t) => `#${t}`).join(" ")}
                      </div>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {createOpen && (
        <CreateRoomSheet
          onClose={() => setCreateOpen(false)}
          onCreated={(roomId) => {
            setCreateOpen(false);
            mutate();
            router.push(`/potluck/${roomId}`);
          }}
        />
      )}
    </div>
  );
}

function CreateRoomSheet({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (roomId: string) => void;
}) {
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("🍝");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  function toggleTag(tag: string) {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag].slice(0, 3)
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError("Give your room a name first.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          emoji,
          description: description.trim(),
          isPublic,
          tags: selectedTags,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not create room.");
      showToast(`${emoji} ${name.trim()} is open!`);
      onCreated(json.room.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create room.");
    } finally {
      setSubmitting(false);
    }
  }

  const sheet = (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        background: "rgba(23,20,16,0.52)",
        backdropFilter: "blur(3px)",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        padding: "12px 12px calc(env(safe-area-inset-bottom, 0px) + 12px)",
      }}
    >
      <motion.form
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={SPRING_SHEET}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        style={{
          width: "100%",
          maxWidth: 460,
          maxHeight: "88dvh",
          overflowY: "auto",
          background: PAPER,
          border: `2.5px solid ${INK}`,
          borderRadius: 24,
          padding: "18px 18px 20px",
          boxShadow: `0 18px 48px rgba(0,0,0,0.28)`,
        }}
      >
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <h2 style={{ fontFamily: DISP, fontWeight: 800, fontSize: 22, color: INK, margin: 0 }}>
              Start a cooking room
            </h2>
            <p style={{ fontFamily: HAND, fontSize: 15, color: TOMATO, margin: "2px 0 0" }}>
              drop recipes, chat &amp; cook together — no expiration date
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              width: 32,
              height: 32,
              borderRadius: 99,
              background: CREAM_WARM,
              border: `2px solid ${INK}`,
              fontWeight: 700,
              color: INK,
            }}
          >
            ✕
          </button>
        </div>

        {/* Emoji picker */}
        <div className="mb-3">
          <div style={{ fontFamily: MONO, fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", color: INK_SOFT, marginBottom: 6 }}>
            VIBE ICON
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {EMOJI_CHOICES.map((em) => {
              const on = emoji === em;
              return (
                <button
                  key={em}
                  type="button"
                  onClick={() => setEmoji(em)}
                  className="active:scale-90 transition-transform"
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 11,
                    fontSize: 18,
                    background: on ? LIME : "#fff",
                    border: `2px solid ${INK}`,
                    boxShadow: on ? `2px 2px 0 ${INK}` : "none",
                  }}
                >
                  {em}
                </button>
              );
            })}
          </div>
        </div>

        {/* Room name */}
        <div className="mb-3">
          <label
            htmlFor="room-name"
            style={{ display: "block", fontFamily: MONO, fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", color: INK_SOFT, marginBottom: 5 }}
          >
            ROOM NAME *
          </label>
          <input
            id="room-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Sunday Roommates, Date Night, Soup Club"
            maxLength={60}
            className="w-full outline-none"
            style={{
              background: "#fff",
              border: `2px solid ${INK}`,
              borderRadius: 12,
              padding: "10px 12px",
              fontFamily: SANS,
              fontSize: 15,
              color: INK,
            }}
          />
        </div>

        {/* Short description */}
        <div className="mb-3">
          <label
            htmlFor="room-desc"
            style={{ display: "block", fontFamily: MONO, fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", color: INK_SOFT, marginBottom: 5 }}
          >
            WHAT&apos;S THIS ROOM ABOUT? (OPTIONAL)
          </label>
          <input
            id="room-desc"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Drop recipes we want to cook this week"
            maxLength={180}
            className="w-full outline-none"
            style={{
              background: "#fff",
              border: `2px solid ${INK}`,
              borderRadius: 12,
              padding: "10px 12px",
              fontFamily: SANS,
              fontSize: 14,
              color: INK,
            }}
          />
        </div>

        {/* Private vs Public toggle */}
        <div className="mb-3">
          <div style={{ fontFamily: MONO, fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", color: INK_SOFT, marginBottom: 6 }}>
            WHO CAN JOIN?
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[
              { pub: false, title: "🔒 Private room", sub: "Friends via invite link" },
              { pub: true, title: "🌍 Public club", sub: "Anyone in Explore" },
            ].map((opt) => {
              const on = isPublic === opt.pub;
              return (
                <button
                  key={String(opt.pub)}
                  type="button"
                  onClick={() => setIsPublic(opt.pub)}
                  className="text-left active:scale-95 transition-transform"
                  style={{
                    background: on ? BUTTER : "#fff",
                    border: `2px solid ${INK}`,
                    borderRadius: 13,
                    padding: "9px 11px",
                    boxShadow: on ? `2px 2px 0 ${INK}` : "none",
                  }}
                >
                  <div style={{ fontFamily: DISP, fontWeight: 700, fontSize: 13.5, color: INK }}>
                    {opt.title}
                  </div>
                  <div style={{ fontFamily: SANS, fontSize: 11, color: INK_SOFT, marginTop: 1 }}>
                    {opt.sub}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tags for public rooms */}
        {isPublic && (
          <div className="mb-3">
            <div style={{ fontFamily: MONO, fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", color: INK_SOFT, marginBottom: 6 }}>
              TAGS (UP TO 3)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ROOM_FILTER_TAGS.filter((t) => t !== "all").map((tag) => {
                const on = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    style={{
                      fontFamily: MONO,
                      fontSize: 11,
                      fontWeight: 700,
                      background: on ? LIME : "#fff",
                      color: INK,
                      border: `1.5px solid ${INK}`,
                      borderRadius: 99,
                      padding: "4px 10px",
                    }}
                  >
                    #{tag}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {error && (
          <p role="alert" style={{ fontFamily: SANS, fontSize: 12.5, color: TOMATO, marginBottom: 10, fontWeight: 600 }}>
            {error}
          </p>
        )}

        <motion.button
          type="submit"
          whileTap={PRESS}
          disabled={submitting || name.trim().length < 2}
          className="w-full"
          style={{
            background: submitting || name.trim().length < 2 ? "#e5dfd3" : TOMATO,
            color: submitting || name.trim().length < 2 ? INK_SOFT : PAPER,
            border: `2.5px solid ${INK}`,
            borderRadius: 14,
            padding: "12px 16px",
            fontFamily: DISP,
            fontWeight: 800,
            fontSize: 16,
            boxShadow: `3px 3px 0 ${INK}`,
          }}
        >
          {submitting ? "Opening room..." : `Open ${emoji} ${name.trim() || "room"} →`}
        </motion.button>
      </motion.form>
    </motion.div>
  );

  if (typeof document === "undefined") return null;
  return createPortal(sheet, document.body);
}
