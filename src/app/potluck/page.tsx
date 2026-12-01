"use client";

import PageHeader from "@/components/layout/PageHeader";
import RoomsBrowser from "@/components/rooms/RoomsBrowser";
import { INK, SURFACE } from "@/lib/theme";

export default function RoomsDirectoryPage() {
  return (
    <div
      className="min-h-[100dvh]"
      style={{
        background: SURFACE,
        backgroundImage: "radial-gradient(rgba(23,20,16,0.05) 1px, transparent 1px)",
        backgroundSize: "13px 13px",
        color: INK,
      }}
    >
      <PageHeader
        title="Rooms"
        subtitle="group kitchens & cooking clubs"
        back={{ href: "/kitchen", label: "Home" }}
      />
      <div className="mx-auto w-full max-w-lg px-4" style={{ paddingBottom: 130 }}>
        <RoomsBrowser />
      </div>
    </div>
  );
}
