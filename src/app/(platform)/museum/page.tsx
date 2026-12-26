import type { Metadata } from "next";
import { Suspense } from "react";
import { RoadShelf } from "@/components/museum/road-shelf";
import { PuzzleShelf } from "@/components/museum/puzzle-shelf";
import { TalesShelf } from "@/components/museum/tales-shelf";
import { BraidShelf } from "@/components/museum/braid-shelf";
import { LittleShelf } from "@/components/museum/little-shelf";
import { MuseumRoom } from "@/components/museum/museum-room";
import { PageHeader } from "@/components/ui/page-header";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { getAppContext, getUserSettings } from "@/features/identity/server";
import { getBraids, getCapsules, getTaleEndings, getPuzzlesDone, getRoadDone, getExhibits, getLittleShelf, getScrapbook, getTrophies } from "@/features/memories/server";
import { shelf } from "@/features/memories/trophies";
import { getRoomState } from "@/features/room/server";

export const metadata: Metadata = { title: "Museum" };

async function MuseumContent() {
  const [{ viewer, partner }, settings] = await Promise.all([getAppContext(), getUserSettings()]);
  const [room, scrapbook, trophies, exhibits, capsuleData, little, braids, tales, puzzles, road] = await Promise.all([
    getRoomState(viewer.roomId, "museum"),
    getScrapbook(),
    getTrophies(),
    getExhibits(),
    getCapsules(),
    getLittleShelf(),
    getBraids(),
    getTaleEndings(),
    getPuzzlesDone(),
    getRoadDone(),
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
          initialCapsules={capsuleData.capsules}
          today={capsuleData.today}
          names={names}
        />
      </div>
      <LittleShelf rows={little} names={names} />
      <BraidShelf rows={braids} names={names} />
      <TalesShelf rows={tales} />
      <PuzzleShelf rows={puzzles} />
      <RoadShelf roads={road.roads} oddments={road.oddments} know={road.know} stars={road.stars} names={names} />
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
