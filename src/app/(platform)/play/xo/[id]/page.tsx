import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { XoTable } from "@/components/arcade/xo-table";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { getScoreboard } from "@/features/arcade/server";
import { MATCH_COLUMNS } from "@/features/arcade/uno";
import type { XoMatchRow } from "@/features/arcade/xo";
import { getAppContext, getUserSettings } from "@/features/identity/server";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "XO" };

async function TableContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ viewer, partner }, settings] = await Promise.all([getAppContext(), getUserSettings()]);
  const supabase = await createClient();
  const [{ data: match }, scoreboard] = await Promise.all([supabase.from("game_matches").select(MATCH_COLUMNS).eq("id", id).eq("game", "xo").maybeSingle(), getScoreboard()]);
  if (!match || !partner) notFound();
  return <XoTable me={viewer} partner={partner} initialMatch={match as unknown as XoMatchRow} initialScoreboard={scoreboard} reduceMotion={settings.reduceMotion} />;
}

export default function XoPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TableContent params={params} />
    </Suspense>
  );
}
