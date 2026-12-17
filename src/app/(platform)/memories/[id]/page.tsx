import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MemoryDetail } from "@/components/memories/memory-detail";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { getAppContext } from "@/features/identity/server";
import { getScrapbook } from "@/features/memories/server";

export const metadata: Metadata = { title: "Memory" };

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { viewer, partner } = await getAppContext();
  const { memories } = await getScrapbook({ fullFor: id });
  const memory = memories.find((m) => m.id === id);
  if (!memory) notFound();
  return <MemoryDetail memory={memory} meId={viewer.id} roomId={viewer.roomId} partnerName={partner?.displayName ?? "Your partner"} />;
}

export default function MemoryPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content params={params} />
    </Suspense>
  );
}
