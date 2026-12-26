import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ClassicTable } from "@/components/arcade/classic-table";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { getScoreboard } from "@/features/arcade/server";
import type { ClassicMatchRow, OdState } from "@/features/arcade/classics";
import { MATCH_COLUMNS } from "@/features/arcade/uno";
import { getAppContext, getUserSettings } from "@/features/identity/server";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "The Land of Oddments" };

async function TableContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ viewer, partner }, settings] = await Promise.all([getAppContext(), getUserSettings()]);
  const supabase = await createClient();
  const [{ data: match }, scoreboard] = await Promise.all([supabase.from("game_matches").select(MATCH_COLUMNS).eq("id", id).eq("game", "od").maybeSingle(), getScoreboard()]);
  if (!match || !partner) notFound();
  return <ClassicTable<OdState> game="od" me={viewer} partner={partner} initialMatch={match as unknown as ClassicMatchRow<OdState>} initialScoreboard={scoreboard} reduceMotion={settings.reduceMotion} />;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TableContent params={params} />
    </Suspense>
  );
}
