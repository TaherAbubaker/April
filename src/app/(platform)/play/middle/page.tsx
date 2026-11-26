import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MimTable } from "@/components/arcade/mim-table";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { getAppContext, getUserSettings } from "@/features/identity/server";

export const metadata: Metadata = { title: "Meet in the Middle" };

async function Content() {
  const [{ viewer, partner }, settings] = await Promise.all([getAppContext(), getUserSettings()]);
  if (!partner) notFound();
  return <MimTable me={viewer} partner={partner} reduceMotion={settings.reduceMotion} />;
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}
