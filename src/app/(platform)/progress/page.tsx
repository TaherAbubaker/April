import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { ComingSoon } from "@/components/ui/coming-soon";
import { Card, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { getAppContext } from "@/features/identity/server";
import { roomProgress } from "@/features/progression/room-level";
import { getRoomState } from "@/features/room/server";
import { RoomLevelMeter } from "@/features/progression/room-level-meter";

export const metadata: Metadata = { title: "Progress" };

async function ProgressContent() {
  const { viewer } = await getAppContext();
  const room = await getRoomState(viewer.roomId);
  const progress = roomProgress(room.xp);

  return (
    <>
      <PageHeader title="Progress" subtitle="What you've grown, together and apart." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardTitle>Your room</CardTitle>
          <div className="mt-4">
            <RoomLevelMeter progress={progress} />
          </div>
          <p className="mt-4 text-sm text-ink-soft">
            Room XP is shared. It grows from things you do together, and it unlocks furniture and decorations. It never
            decays and there are no daily streaks to keep up.
          </p>
        </Card>
        <ComingSoon
          milestone={6}
          summary="Per-player progression arrives with the game platform, so every number is earned from real matches."
          planned={["Player XP and levels", "Achievements", "Rivalry stats", "Match history"]}
        />
      </div>
    </>
  );
}

export default function ProgressPage() {
  // The signed-in data streams in behind its own boundary so navigating here is instant.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProgressContent />
    </Suspense>
  );
}
