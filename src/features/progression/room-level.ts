/**
 * Room XP → level curve. Mirrors the generated `level` column on `room_progression`
 * (supabase/migrations/0001_identity_and_rooms.sql). Keep both in sync.
 *
 * Cumulative XP needed to reach level L is 50 * (L - 1) * L:
 * L2 = 100, L3 = 300, L5 = 1000, L10 = 4500, L20 = 19000.
 */

export function xpForLevel(level: number): number {
  const l = Math.max(1, Math.floor(level));
  return 50 * (l - 1) * l;
}

export function levelForXp(xp: number): number {
  const safe = Math.max(0, Math.floor(xp));
  // Integer-safe: start from the float estimate, then correct for rounding at boundaries.
  let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + safe / 12.5)) / 2));
  while (xpForLevel(level + 1) <= safe) level += 1;
  while (level > 1 && xpForLevel(level) > safe) level -= 1;
  return level;
}

/** Milestone names from the product vision. Levels in between keep the last milestone's name. */
const MILESTONES: ReadonlyArray<{ level: number; title: string }> = [
  { level: 1, title: "First Home" },
  { level: 5, title: "Getting Cozy" },
  { level: 10, title: "Gaming Paradise" },
  { level: 20, title: "Our Little World" },
];

export function roomTitleForLevel(level: number): string {
  let title = MILESTONES[0].title;
  for (const m of MILESTONES) if (level >= m.level) title = m.title;
  return title;
}

export interface RoomProgress {
  level: number;
  title: string;
  xp: number;
  /** XP earned within the current level. */
  into: number;
  /** XP span of the current level. */
  span: number;
  /** 0..1 progress to the next level. */
  fraction: number;
}

export function roomProgress(xp: number): RoomProgress {
  const level = levelForXp(xp);
  const floor = xpForLevel(level);
  const span = xpForLevel(level + 1) - floor;
  const into = Math.max(0, xp - floor);
  return { level, title: roomTitleForLevel(level), xp, into, span, fraction: Math.min(1, into / span) };
}
