import type { Metadata } from "next";
import { Suspense } from "react";
import { BirthdayGate } from "@/components/birthday/birthday-gate";
import { BirthdayRoom } from "@/components/birthday/birthday-room";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { getAppContext, getUserSettings } from "@/features/identity/server";
import { getRoomState } from "@/features/room/server";

export const metadata: Metadata = { title: "Birthday Room", robots: { index: false, follow: false } };

async function RoomContent() {
  const [{ viewer, partner }, settings] = await Promise.all([getAppContext(), getUserSettings()]);
  const room = await getRoomState(viewer.roomId, "birthday");
  return <BirthdayRoom room={room} me={viewer} partner={partner} reduceMotion={settings.reduceMotion} />;
}

export default function BirthdayPage() {
  return (
    <BirthdayGate>
      <Suspense fallback={<PageSkeleton />}>
        <RoomContent />
      </Suspense>
    </BirthdayGate>
  );
}
