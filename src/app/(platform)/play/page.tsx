import type { Metadata } from "next";
import { Suspense } from "react";
import { ArcadeLounge } from "@/components/arcade/arcade-lounge";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { getScoreboard } from "@/features/arcade/server";
import { getAppContext, getUserSettings } from "@/features/identity/server";
import { getRoomState } from "@/features/room/server";

export const metadata: Metadata = { title: "Play" };

async function PlayContent() {
  const [{ viewer, partner }, settings] = await Promise.all([getAppContext(), getUserSettings()]);
  const [room, scoreboard] = await Promise.all([getRoomState(viewer.roomId), getScoreboard()]);
  return (
    <>
      <header className="mb-4">
        <h1 className="font-display text-3xl font-semibold tracking-tight">The Arcade</h1>
        <p className="mt-0.5 text-ink-soft">Games for the two of you.</p>
      </header>
      <ArcadeLounge
        me={viewer}
        partner={partner}
        roomId={viewer.roomId}
        xp={room.xp}
        catAccessory={room.life.catAccessory}
        initialScoreboard={scoreboard}
        reduceMotion={settings.reduceMotion}
      />
    </>
  );
}

export default function PlayPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PlayContent />
    </Suspense>
  );
}
