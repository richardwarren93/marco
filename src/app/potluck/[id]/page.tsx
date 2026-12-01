"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import RoomChatView from "@/components/rooms/RoomChatView";
import { HAND, INK_SOFT, SURFACE } from "@/lib/theme";

export default function RoomPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? "";

  return (
    <Suspense
      fallback={
        <div
          className="flex items-center justify-center"
          style={{ height: "100dvh", background: SURFACE }}
        >
          <p style={{ fontFamily: HAND, fontSize: 17, color: INK_SOFT }}>opening room…</p>
        </div>
      }
    >
      <RoomChatView roomId={id} />
    </Suspense>
  );
}
