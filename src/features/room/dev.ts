import { xpForLevel } from "@/features/progression/room-level";

/** Dev only: `?level=7` pretends the room is at that level, so unlocks and growth can be previewed. */
export function devXpOverride(): number | null {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined") return null;
  const raw = new URLSearchParams(window.location.search).get("level");
  const level = raw === null ? NaN : Number(raw);
  return Number.isInteger(level) && level >= 1 && level <= 50 ? xpForLevel(level) : null;
}
