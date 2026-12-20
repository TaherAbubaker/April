import { gameName } from "../progression/overview.ts";

export type Mood = "heart" | "star" | "sleepy" | "silly" | "teary";
export const MOODS: readonly { key: Mood; label: string }[] = [
  { key: "heart", label: "Loved" },
  { key: "star", label: "Proud" },
  { key: "sleepy", label: "Sleepy" },
  { key: "silly", label: "Silly" },
  { key: "teary", label: "Teary-happy" },
];
export const asMood = (v: unknown): Mood | null => (MOODS.some((m) => m.key === v) ? (v as Mood) : null);

/** The little stamp on a card. The server picks the key; the words live here. */
export const STAMPS: Record<string, string> = {
  first: "FIRST!",
  teamwork: "Teamwork!",
  never_give_up: "Never give up",
  phew: "Phew!",
  gg: "Good game!",
  hello: "Hello!",
};
export const stampText = (key: string) => STAMPS[key] ?? "Kept";

export interface Caption {
  author: string;
  body: string;
  mood: Mood | null;
  updatedAt: string;
}

export interface GameSnapshot {
  game?: string;
  players?: { id: string; name: string }[];
  winner?: string | null;
  coop?: boolean;
  ok?: boolean | null;
  /** A Harbor Lights passenger's keepsake. */
  keepsake?: { name: string; gift: string };
  /** Set on the memory an opened time capsule leaves behind. */
  capsule?: string;
  notes?: number;
  /** A Studio creation kept as a memory: the finished picture (or page) is frozen inside. */
  ckind?: string;
  creation?: string;
  art?: { w: number; h: number; px: string };
  page?: { bg: string; items: { id: string; art: { w: number; h: number; px: string }; x: number; y: number; s: number }[]; notes: { t: string; x: number; y: number }[] };
  message?: string;
}

export interface Photo {
  id: string;
  path: string;
  thumbPath: string;
  width: number;
  height: number;
  /** Short-lived signed links; null if signing failed. */
  thumbUrl: string | null;
  url: string | null;
}

export interface Memory {
  id: string;
  kind: "game" | "note";
  title: string | null;
  occurredAt: string;
  snapshot: GameSnapshot;
  stamp: string;
  pinned: boolean;
  keptBy: string | null;
  deletedAt: string | null;
  /** Days left to bring a removed memory back; null while it is kept. */
  daysLeft: number | null;
  captions: Caption[];
  photos: Photo[];
}

export interface Suggestion {
  id: string;
  sourceId: string;
  reason: string;
  game: string;
  at: string;
}

export interface Scrapbook {
  memories: Memory[];
  suggestions: Suggestion[];
}

export const EMPTY_SCRAPBOOK: Scrapbook = { memories: [], suggestions: [] };

/** "Harbor Lights" for a game, the note's own title for a note. */
export function memoryTitle(m: Pick<Memory, "kind" | "title" | "snapshot">): string {
  if (m.kind === "note") return m.title ?? "A note";
  if (m.snapshot.keepsake && m.title) return m.title;
  return gameName(m.snapshot.game ?? "");
}

/** One warm line about how it went, written from the viewer's side. */
export function memoryHeadline(m: Pick<Memory, "kind" | "snapshot">, meId: string): string | null {
  if (m.snapshot.capsule) return "A time capsule, opened";
  if (m.snapshot.creation) return m.snapshot.message ? `A postcard: “${m.snapshot.message.slice(0, 80)}”` : "Made in the Studio";
  if (m.kind !== "game") return null;
  const s = m.snapshot;
  if (s.keepsake) return `A keepsake from Harbor Lights, from ${s.keepsake.name}`;
  if (s.coop) return s.ok ? "You did it together" : "Not this time, but together";
  if (!s.winner) return "A draw";
  const winner = s.players?.find((p) => p.id === s.winner);
  if (s.winner === meId) return "You won";
  return `${winner?.name ?? "Your partner"} won`;
}

export const SUGGESTION_WORDS: Record<string, string> = {
  first: "Your first time playing this",
  teamwork: "You beat it together",
  draw: "Neck and neck",
  streak: "Three wins in a row",
};

const DAY = 24 * 3600 * 1000;
export const RECOVERY_DAYS = 30;
/** Whole days left before a removed memory is gone for good (0 once it is due). */
export function daysLeft(deletedAt: string, now: number): number {
  return Math.max(0, Math.ceil((new Date(deletedAt).getTime() + RECOVERY_DAYS * DAY - now) / DAY));
}

export function captionOf(m: Memory, userId: string): Caption | undefined {
  return m.captions.find((c) => c.author === userId);
}

/** "5 Jan 2026" in the viewer's own locale, stable between server and browser. */
export function niceDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
