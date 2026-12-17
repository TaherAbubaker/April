import { gameName } from "../progression/overview.ts";

export type Rarity = "common" | "uncommon" | "rare" | "legendary";

export interface CatalogRow {
  key: string;
  name: string;
  hint: string;
  category: string;
  rarity: Rarity;
  scope: "together" | "person";
  hidden: boolean;
  sort: number;
}

export interface EarnedRow {
  key: string;
  unlockedAt: string;
  context: { game?: string; source?: string };
  earnedBy: string | null;
  matchId: string | null;
}

export interface Trophy {
  key: string;
  category: string;
  rarity: Rarity;
  earned: boolean;
  /** A hidden trophy shows as a mystery until it is earned. */
  mystery: boolean;
  name: string;
  hint: string;
  /** "Earned together" / "Earned by Taher" */
  who: string | null;
  /** "While playing XO" */
  story: string | null;
  unlockedAt: string | null;
}

export const RARITY_LABEL: Record<Rarity, string> = { common: "Common", uncommon: "Uncommon", rare: "Rare", legendary: "Legendary" };
const RARITY_ORDER: Rarity[] = ["common", "uncommon", "rare", "legendary"];

/** Earned ones first (newest first), then what is still to find, easiest first. */
export function shelf(catalog: CatalogRow[], earned: EarnedRow[], names: Record<string, string>): Trophy[] {
  const got = new Map(earned.map((e) => [e.key, e]));
  const items: Trophy[] = catalog.map((c) => {
    const e = got.get(c.key);
    const mystery = c.hidden && !e;
    return {
      key: c.key,
      category: c.category,
      rarity: c.rarity,
      earned: !!e,
      mystery,
      name: mystery ? "A mystery" : c.name,
      hint: mystery ? "Keep playing together and you might find it." : c.hint,
      who: e ? (e.earnedBy ? `Earned by ${names[e.earnedBy] ?? "one of you"}` : "Earned together") : null,
      story: e ? (e.context.game ? `While playing ${gameName(e.context.game)}` : e.context.source === "lamplight" ? "On a Lamplight night" : null) : null,
      unlockedAt: e?.unlockedAt ?? null,
    };
  });
  const order = new Map(catalog.map((c) => [c.key, c.sort]));
  return items.sort((x, y) => {
    if (x.earned !== y.earned) return x.earned ? -1 : 1;
    if (x.earned && y.earned) return (y.unlockedAt ?? "").localeCompare(x.unlockedAt ?? "");
    return RARITY_ORDER.indexOf(x.rarity) - RARITY_ORDER.indexOf(y.rarity) || (order.get(x.key) ?? 0) - (order.get(y.key) ?? 0);
  });
}
