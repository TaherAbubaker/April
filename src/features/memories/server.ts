import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { asMood, daysLeft, EMPTY_SCRAPBOOK, type Caption, type Memory, type Scrapbook } from "./types";

interface MemoryRow {
  id: string;
  kind: "game" | "note";
  title: string | null;
  occurred_at: string;
  snapshot: Memory["snapshot"] | null;
  stamp: string;
  pinned: boolean;
  kept_by: string | null;
  deleted_at: string | null;
}
interface CaptionRow { memory_id: string; author: string; body: string; mood: string | null; updated_at: string }
interface SuggestionRow { id: string; source_id: string; reason: string; created_at: string; expires_at: string; dismissed_at: string | null }

/** Everything the Scrapbook shows. The 30-day clock runs first, so removed things go when they are due. */
export async function getScrapbook(): Promise<Scrapbook> {
  await connection();
  const supabase = await createClient();
  await supabase.rpc("memories_purge");
  const [mem, cap, sug] = await Promise.all([
    supabase.from("memories").select("id, kind, title, occurred_at, snapshot, stamp, pinned, kept_by, deleted_at").order("occurred_at", { ascending: false }),
    supabase.from("memory_captions").select("memory_id, author, body, mood, updated_at"),
    supabase.from("memory_suggestions").select("id, source_id, reason, created_at, expires_at, dismissed_at").order("created_at", { ascending: false }),
  ]);
  if (mem.error || !mem.data) return EMPTY_SCRAPBOOK;

  const captions = new Map<string, Caption[]>();
  for (const c of (cap.data ?? []) as CaptionRow[]) {
    const list = captions.get(c.memory_id) ?? [];
    list.push({ author: c.author, body: c.body, mood: asMood(c.mood), updatedAt: c.updated_at });
    captions.set(c.memory_id, list);
  }
  const memories: Memory[] = (mem.data as MemoryRow[]).map((m) => ({
    id: m.id,
    kind: m.kind,
    title: m.title,
    occurredAt: m.occurred_at,
    snapshot: m.snapshot ?? {},
    stamp: m.stamp,
    pinned: m.pinned,
    keptBy: m.kept_by,
    deletedAt: m.deleted_at,
    daysLeft: m.deleted_at ? daysLeft(m.deleted_at, Date.now()) : null,
    captions: captions.get(m.id) ?? [],
  }));

  // The match's game, so a suggestion can say what it was without another query.
  const open = ((sug.data ?? []) as SuggestionRow[]).filter((s) => !s.dismissed_at && new Date(s.expires_at).getTime() > Date.now());
  const ids = open.map((s) => s.source_id);
  const games = new Map<string, string>();
  if (ids.length) {
    const { data } = await supabase.from("game_matches").select("id, game").in("id", ids);
    for (const g of (data ?? []) as { id: string; game: string }[]) games.set(g.id, g.game);
  }
  return {
    memories,
    suggestions: open.map((s) => ({ id: s.id, sourceId: s.source_id, reason: s.reason, game: games.get(s.source_id) ?? "", at: s.created_at })),
  };
}

