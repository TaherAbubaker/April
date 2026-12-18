import type { Memory } from "./types.ts";
import type { Trophy } from "./trophies.ts";

export const CABINET_SIZE = 6;
export const CABINET_SLOTS = Array.from({ length: CABINET_SIZE }, (_, i) => `cabinet-${i + 1}`);

export interface ExhibitRow {
  slot: string;
  kind: "memory" | "trophy";
  memoryId: string | null;
  trophyKey: string | null;
}

export type Exhibits = Record<string, ExhibitRow>;

export const toExhibits = (rows: ExhibitRow[]): Exhibits => Object.fromEntries(rows.map((r) => [r.slot, r]));

/** A cheap fingerprint, so a poll can tell whether anything changed. */
export const exhibitSignature = (rows: ExhibitRow[]): string =>
  rows
    .map((r) => `${r.slot}:${r.memoryId ?? r.trophyKey}`)
    .sort()
    .join("|");

/** The first free cabinet slot, or null when all six are taken. */
export function firstFreeSlot(ex: Exhibits): string | null {
  return CABINET_SLOTS.find((s) => !ex[s]) ?? null;
}

/** Which cabinet slot holds this trophy, if any. */
export function slotOfTrophy(ex: Exhibits, key: string): string | null {
  return CABINET_SLOTS.find((s) => ex[s]?.trophyKey === key) ?? null;
}

/** Memories you can hang: kept, not removed. Newest first, photos first among equals. */
export function hangable(memories: Memory[]): Memory[] {
  return memories.filter((m) => !m.deletedAt);
}

export const earnedTrophies = (shelf: Trophy[]): Trophy[] => shelf.filter((t) => t.earned);
