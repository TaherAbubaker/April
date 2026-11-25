import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LampTable } from "@/components/arcade/lamp-table";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { getAppContext, getUserSettings } from "@/features/identity/server";

export const metadata: Metadata = { title: "Lamplight" };

async function LampContent() {
  const [{ viewer, partner }, settings] = await Promise.all([getAppContext(), getUserSettings()]);
  if (!partner) notFound();
  return <LampTable me={viewer} partner={partner} reduceMotion={settings.reduceMotion} />;
}

export default function LamplightPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LampContent />
    </Suspense>
  );
}
