import type { Metadata } from "next";
import { Suspense } from "react";
import { StudioHub } from "@/components/studio/studio-hub";
import { PageHeader } from "@/components/ui/page-header";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { getAppContext } from "@/features/identity/server";
import { getStudio } from "@/features/studio/server";

export const metadata: Metadata = { title: "Studio" };

async function StudioContent() {
  const [{ viewer, partner }, studio] = await Promise.all([getAppContext(), getStudio()]);
  const names: Record<string, string> = { [viewer.id]: viewer.displayName, ...(partner ? { [partner.id]: partner.displayName } : {}) };
  return (
    <>
      <PageHeader title="Studio" subtitle="Make things together, and for each other." />
      <StudioHub meId={viewer.id} partnerId={partner?.id ?? null} names={names} creations={studio.creations} gifts={studio.gifts} />
    </>
  );
}

export default function StudioPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <StudioContent />
    </Suspense>
  );
}
