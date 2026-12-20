import type { Metadata } from "next";
import { Suspense } from "react";
import { ScrapbookView } from "@/components/memories/scrapbook";
import { PageHeader } from "@/components/ui/page-header";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { getAppContext } from "@/features/identity/server";
import { getCapsules, getScrapbook, getTimeline, getTrophies } from "@/features/memories/server";

export const metadata: Metadata = { title: "Memories" };

async function MemoriesContent() {
  const { viewer, partner } = await getAppContext();
  const [data, timeline, trophies, capsules] = await Promise.all([getScrapbook(), getTimeline(), getTrophies(), getCapsules()]);
  const names: Record<string, string> = { [viewer.id]: viewer.displayName, ...(partner ? { [partner.id]: partner.displayName } : {}) };
  return (
    <>
      <PageHeader title="Memories" subtitle="Keep the moments that matter." />
      <ScrapbookView data={data} timeline={timeline} trophies={trophies} capsules={capsules} names={names} meId={viewer.id} roomId={viewer.roomId} partnerName={partner?.displayName ?? "Your partner"} />
    </>
  );
}

export default function MemoriesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MemoriesContent />
    </Suspense>
  );
}
