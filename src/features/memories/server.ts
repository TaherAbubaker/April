import "server-only";
import type { LtShelfRow, MpBraidRow } from "@/features/arcade/classics";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { BUCKET } from "./photo";
import type { TimelineEvent } from "./timeline";
import { mapCapsules, type Capsule } from "./capsules";
import type { ExhibitRow } from "./museum";
import type { CatalogRow, EarnedRow } from "./trophies";
import { asMood, daysLeft, EMPTY_SCRAPBOOK, type Caption, type Memory, type Photo, type Scrapbook } from "./types";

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
interface PhotoRow { id: string; memory_id: string; path: string; thumb_path: string; width: number; height: number; position: number }
interface SuggestionRow { id: string; source_id: string; reason: string; created_at: string; expires_at: string; dismissed_at: string | null }

/** Everything the Scrapbook shows. The 30-day clock runs first, so removed things go when they are due. */
export async function getScrapbook(opts: { fullFor?: string } = {}): Promise<Scrapbook> {
  await connection();
  const supabase = await createClient();
  const purge = await supabase.rpc("memories_purge");
  const gone = (purge.data as { paths?: string[] } | null)?.paths ?? [];
  if (gone.length) await supabase.storage.from(BUCKET).remove(gone); // a failure leaves a private, unreferenced file
  const [mem, cap, pho, sug] = await Promise.all([
    supabase.from("memories").select("id, kind, title, occurred_at, snapshot, stamp, pinned, kept_by, deleted_at").order("occurred_at", { ascending: false }),
    supabase.from("memory_captions").select("memory_id, author, body, mood, updated_at"),
    supabase.from("memory_photos").select("id, memory_id, path, thumb_path, width, height, position").order("position", { ascending: true }),
    supabase.from("memory_suggestions").select("id, source_id, reason, created_at, expires_at, dismissed_at").order("created_at", { ascending: false }),
  ]);
  if (mem.error || !mem.data) return EMPTY_SCRAPBOOK;

  const captions = new Map<string, Caption[]>();
  for (const c of (cap.data ?? []) as CaptionRow[]) {
    const list = captions.get(c.memory_id) ?? [];
    list.push({ author: c.author, body: c.body, mood: asMood(c.mood), updatedAt: c.updated_at });
    captions.set(c.memory_id, list);
  }
  // Short-lived signed links: thumbnails for everything, the big picture only for the memory being opened.
  const photoRows = (pho.data ?? []) as PhotoRow[];
  const wanted = photoRows.flatMap((p) => [p.thumb_path, ...(p.memory_id === opts.fullFor ? [p.path] : [])]);
  const signed = new Map<string, string>();
  if (wanted.length) {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(wanted, 3600);
    for (const d of data ?? []) if (d.path && d.signedUrl) signed.set(d.path, d.signedUrl);
  }
  const photos = new Map<string, Photo[]>();
  for (const p of photoRows) {
    const list = photos.get(p.memory_id) ?? [];
    list.push({ id: p.id, path: p.path, thumbPath: p.thumb_path, width: p.width, height: p.height, thumbUrl: signed.get(p.thumb_path) ?? null, url: signed.get(p.path) ?? null });
    photos.set(p.memory_id, list);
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
    photos: photos.get(m.id) ?? [],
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


/** The whole story so far, newest first, with the current time so "Today in April" is decided on the server. */
export async function getTimeline(): Promise<{ events: TimelineEvent[]; nowIso: string }> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.rpc("timeline_get");
  return { events: Array.isArray(data) ? (data as TimelineEvent[]) : [], nowIso: new Date().toISOString() };
}

/** Every trophy in the catalog and which of them you have earned, with the story of how. */
export async function getTrophies(): Promise<{ catalog: CatalogRow[]; earned: EarnedRow[] }> {
  await connection();
  const supabase = await createClient();
  const [cat, got] = await Promise.all([
    supabase.from("trophy_catalog").select("key, name, hint, category, rarity, scope, hidden, sort").order("sort", { ascending: true }),
    supabase.from("room_achievements").select("key, unlocked_at, context, earned_by, match_id"),
  ]);
  return {
    catalog: (cat.data ?? []) as CatalogRow[],
    earned: ((got.data ?? []) as { key: string; unlocked_at: string; context: EarnedRow["context"] | null; earned_by: string | null; match_id: string | null }[]).map((e) => ({
      key: e.key,
      unlockedAt: e.unlocked_at,
      context: e.context ?? {},
      earnedBy: e.earned_by,
      matchId: e.match_id,
    })),
  };
}

/** What hangs on the Museum walls and sits in the cabinet. */
export async function getExhibits(): Promise<ExhibitRow[]> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.from("exhibits").select("slot, kind, memory_id, trophy_key");
  return (data ?? []).map((r) => ({ slot: r.slot, kind: r.kind as ExhibitRow["kind"], memoryId: r.memory_id, trophyKey: r.trophy_key }));
}

/** Every round of Little Things you have played, newest first. */
export async function getLittleShelf(): Promise<LtShelfRow[]> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.from("lt_shelf").select("id, round, theme, user_a, obj_a, why_a, user_b, obj_b, why_b, same, made_at").order("made_at", { ascending: false }).order("round", { ascending: false }).limit(60);
  return (data ?? []) as LtShelfRow[];
}

/** Every Mirror Pond you have played, newest first. */
export async function getBraids(): Promise<MpBraidRow[]> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.from("mp_braids").select("id, user_a, user_b, scores, trails, made_at").order("made_at", { ascending: false }).limit(24);
  return (data ?? []) as MpBraidRow[];
}

/** Every puzzle you two have solved in the Puzzle Nook. */
export async function getPuzzlesDone(): Promise<{ kind: string; diff: string; mode: string; secs: number }[]> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.from("pz_done").select("kind, diff, mode, secs").order("made_at", { ascending: false }).limit(500);
  return (data ?? []) as { kind: string; diff: string; mode: string; secs: number }[];
}

/** Finished Long Road journeys and Land of Oddments quests. */
export async function getRoadDone() {
  await connection();
  const supabase = await createClient();
  const [roads, oddments, know, stars] = await Promise.all([
    supabase.from("lr_done").select("mode, ok, winner, turns, gates, hero_a, hero_b").order("made_at", { ascending: false }).limit(300),
    supabase.from("od_done").select("mode, ending, trinkets, hearts, winner").order("made_at", { ascending: false }).limit(300),
    supabase.from("kp_done").select("score, total").order("made_at", { ascending: false }).limit(300),
    supabase.from("st_done").select("score, storms").order("made_at", { ascending: false }).limit(300),
  ]);
  return {
    roads: (roads.data ?? []) as { mode: string; ok: boolean; winner: string | null; turns: number; gates: number; hero_a: string | null; hero_b: string | null }[],
    oddments: (oddments.data ?? []) as { mode: string; ending: string; trinkets: number; hearts: number; winner: string | null }[],
    know: (know.data ?? []) as { score: number; total: number }[],
    stars: (stars.data ?? []) as { score: number; storms: number }[],
  };
}

/** Every Dungeon Tales ending you have found. */
export async function getTaleEndings(): Promise<{ story: string; ending: string; kind: string; title: string }[]> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.from("dg_endings").select("story, ending, kind, title").order("found_at", { ascending: true });
  return (data ?? []) as { story: string; ending: string; kind: string; title: string }[];
}

/** The capsule shelf. Bodies are only ever returned by the database for capsules that have been opened. */
export async function getCapsules(): Promise<{ capsules: Capsule[]; today: string }> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.rpc("capsule_list");
  return { capsules: mapCapsules(data), today: new Date().toISOString().slice(0, 10) };
}

