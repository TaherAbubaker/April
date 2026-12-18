export type CapsuleState = "sealed" | "ready" | "opened";

export interface CapsuleItem {
  author: string | null;
  body: string;
  at: string;
}

export interface Capsule {
  id: string;
  title: string;
  unlockOn: string; // yyyy-mm-dd (UTC day)
  createdAt: string;
  createdBy: string | null;
  openedAt: string | null;
  memoryId: string | null;
  state: CapsuleState;
  daysLeft: number;
  /** How many notes are inside, and how many of them are mine. Bodies stay hidden until it is opened. */
  notes: number;
  mine: number;
  items: CapsuleItem[];
}

export const MAX_NOTES = 30;
export const MAX_SEALED = 12;
export const NOTE_LIMIT = 1000;
export const TITLE_LIMIT = 60;

interface RawCapsule {
  id: string;
  title: string;
  unlock_on: string;
  created_at: string;
  created_by: string | null;
  opened_at: string | null;
  memory_id: string | null;
  state: string;
  days_left: number;
  notes: number;
  mine: number;
  items: { author: string | null; body: string; at: string }[] | null;
}

export function mapCapsules(raw: unknown): Capsule[] {
  if (!Array.isArray(raw)) return [];
  return (raw as RawCapsule[]).map((c) => ({
    id: c.id,
    title: c.title,
    unlockOn: c.unlock_on,
    createdAt: c.created_at,
    createdBy: c.created_by,
    openedAt: c.opened_at,
    memoryId: c.memory_id,
    state: c.state === "opened" ? "opened" : c.state === "ready" ? "ready" : "sealed",
    daysLeft: Number(c.days_left),
    notes: Number(c.notes),
    mine: Number(c.mine),
    items: (c.items ?? []).map((i) => ({ author: i.author, body: i.body, at: i.at })),
  }));
}

/** "Opens in 3 days", "Opens tomorrow", "Ready to open", "Opened". */
export function whenText(c: Pick<Capsule, "state" | "daysLeft">): string {
  if (c.state === "opened") return "Opened";
  if (c.state === "ready") return "Ready to open";
  return c.daysLeft === 1 ? "Opens tomorrow" : `Opens in ${c.daysLeft} days`;
}

/** What the wall shelf shows: ready ones first, then the nearest sealed, then the latest opened. Five fit. */
export function shelfCapsules(list: Capsule[], max = 5): Capsule[] {
  const rank = (c: Capsule) => (c.state === "ready" ? 0 : c.state === "sealed" ? 1 : 2);
  return [...list]
    .sort((x, y) => rank(x) - rank(y) || (x.state === "opened" ? (y.openedAt ?? "").localeCompare(x.openedAt ?? "") : x.unlockOn.localeCompare(y.unlockOn)))
    .slice(0, max);
}

export const friendlyCapsuleError = (message: string): string =>
  /date_must_be_later/.test(message) ? "Pick a day after today."
  : /date_too_far/.test(message) ? "Five years is the longest a capsule can sleep."
  : /bad_title/.test(message) ? "Give it a name first."
  : /bad_body/.test(message) ? "Write something first."
  : /too_many_sealed/.test(message) ? "That's a lot of sealed capsules. Open one first."
  : /capsule_full/.test(message) ? "This capsule is full."
  : /already_sealed_shut/.test(message) ? "Its day has come, so it's closed to new notes."
  : /not_yet/.test(message) ? "Not yet. It opens on its day."
  : "Couldn't do that just now. Try again?";
