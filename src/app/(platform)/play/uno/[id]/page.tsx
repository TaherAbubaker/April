import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { UnoTable } from "@/components/arcade/uno-table";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { getScoreboard } from "@/features/arcade/server";
import { MATCH_COLUMNS, type MatchRow } from "@/features/arcade/uno";
import { getAppContext, getUserSettings } from "@/features/identity/server";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "UNO" };

async function TableContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ viewer, partner }, settings] = await Promise.all([getAppContext(), getUserSettings()]);
  const supabase = await createClient();
  const [{ data: match }, { data: hand }, scoreboard] = await Promise.all([
    supabase.from("game_matches").select(MATCH_COLUMNS).eq("id", id).eq("game", "uno").maybeSingle(),
    supabase.from("game_hands").select("cards").eq("match_id", id).eq("user_id", viewer.id).maybeSingle(),
    getScoreboard(),
  ]);
  if (!match || !partner) notFound();
  return (
    <UnoTable
      me={viewer}
      partner={partner}
      initialMatch={match as MatchRow}
      initialHand={(hand?.cards as string[] | undefined) ?? []}
      initialScoreboard={scoreboard}
      reduceMotion={settings.reduceMotion}
    />
  );
}

export default function UnoPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TableContent params={params} />
    </Suspense>
  );
}
