import type { Metadata } from "next";
import { Suspense } from "react";
import { MuseumRoom } from "@/components/museum/museum-room";
import { PageHeader } from "@/components/ui/page-header";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { getAppContext, getUserSettings } from "@/features/identity/server";
import { getExhibits, getScrapbook, getTrophies } from "@/features/memories/server";
import { shelf } from "@/features/memories/trophies";
import { getRoomState } from "@/features/room/server";

export const metadata: Metadata = { title: "Museum" };

async function MuseumContent() {
  const [{ viewer, partner }, settings] = await Promise.all([getAppContext(), getUserSettings()]);
  const [room, scrapbook, trophies, exhibits] = await Promise.all([
    getRoomState(viewer.roomId, "museum"),
    getScrapbook(),
    getTrophies(),
    getExhibits(),
  ]);
  const names: Record<string, string> = { [viewer.id]: viewer.displayName, ...(partner ? { [partner.id]: partner.displayName } : {}) };
  return (
    <>
      <PageHeader title="The Museum" subtitle="Everything you've kept, hung on the wall." />
      <div className="max-w-[40rem]">
        <MuseumRoom
          room={room}
          me={viewer}
          partner={partner}
          reduceMotion={settings.reduceMotion}
          memories={scrapbook.memories}
          trophies={shelf(trophies.catalog, trophies.earned, names)}
          initialExhibits={exhibits}
        />
      </div>
    </>
  );
}

export default function MuseumPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MuseumContent />
    </Suspense>
  );
}
