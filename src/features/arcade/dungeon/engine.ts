import type { Cond, Story } from "./validate";

export type DgClass = "knight" | "rogue" | "mage" | "bard";
export const CLASSES: { key: DgClass; name: string; blurb: string; main: string; side: string }[] = [
  { key: "knight", name: "Knight", blurb: "Steel and nerve. Stands in the door so you don't have to.", main: "might", side: "charm" },
  { key: "rogue", name: "Rogue", blurb: "Quick hands, quicker eyes. Locks are suggestions.", main: "wits", side: "might" },
  { key: "mage", name: "Mage", blurb: "Reads the old words and the weather, sometimes both.", main: "magic", side: "wits" },
  { key: "bard", name: "Bard", blurb: "Talks to anyone, sings to anything.", main: "charm", side: "magic" },
];

export interface DgView { cls: Record<string, string>; items: string[]; flags: string[] }

/** Mirrors dg_cond in 0050_dungeon_tales.sql. The server decides; this only greys out what is locked. */
export function condOk(c: Cond | undefined, s: DgView): boolean {
  if (!c) return true;
  if (c.flag && !s.flags.includes(c.flag)) return false;
  if (c.notflag && s.flags.includes(c.notflag)) return false;
  if (c.item && !s.items.includes(c.item)) return false;
  if (c.notitem && s.items.includes(c.notitem)) return false;
  if (c.flags && !c.flags.every((f) => s.flags.includes(f))) return false;
  if (c.class && !Object.values(s.cls).includes(c.class)) return false;
  return true;
}

export function lockedReason(c: Cond): string {
  if (c.class) return `Needs a ${c.class} in the party`;
  if (c.item) return `Needs the ${c.item.replace(/_/g, " ")}`;
  if (c.flag || c.flags) return "You do not know enough yet";
  return "Not yet";
}

/** Mirrors dg_bonus. */
export function bonusFor(cls: Record<string, string>, stat: string): number {
  let best = 0;
  for (const v of Object.values(cls)) {
    const c = CLASSES.find((x) => x.key === v);
    if (!c) continue;
    best = Math.max(best, c.main === stat ? 3 : c.side === stat ? 1 : 0);
  }
  return best;
}

export type { Story };
