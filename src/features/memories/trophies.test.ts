import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { shelf, type CatalogRow, type EarnedRow } from "./trophies.ts";

const row = (key: string, rarity: CatalogRow["rarity"], sort: number, hidden = false): CatalogRow => ({ key, name: key.toUpperCase(), hint: `Do ${key}`, category: "Playing", rarity, scope: "together", hidden, sort });
const catalog = [row("a", "common", 1), row("b", "rare", 2), row("c", "common", 3, true), row("d", "uncommon", 4)];
const earned: EarnedRow[] = [
  { key: "a", unlockedAt: "2026-03-01T00:00:00Z", context: { game: "xo" }, earnedBy: null, matchId: "m1" },
  { key: "d", unlockedAt: "2026-05-01T00:00:00Z", context: {}, earnedBy: "u1", matchId: null },
];

describe("trophy shelf", () => {
  const s = shelf(catalog, earned, { u1: "Taher" });

  it("puts earned trophies first, newest first, then what is left from easiest to hardest", () => {
    assert.deepEqual(s.map((t) => t.key), ["d", "a", "c", "b"]);
  });

  it("tells how and where a trophy was earned", () => {
    const a = s.find((t) => t.key === "a")!;
    assert.equal(a.who, "Earned together");
    assert.equal(a.story, "While playing XO");
    assert.equal(s.find((t) => t.key === "d")!.who, "Earned by Taher");
  });

  it("keeps hidden trophies a mystery until they are earned", () => {
    const c = s.find((t) => t.key === "c")!;
    assert.equal(c.mystery, true);
    assert.equal(c.name, "A mystery");
    const got = shelf(catalog, [...earned, { key: "c", unlockedAt: "2026-06-01T00:00:00Z", context: { source: "lamplight" }, earnedBy: null, matchId: null }], {});
    const c2 = got.find((t) => t.key === "c")!;
    assert.equal(c2.mystery, false);
    assert.equal(c2.name, "C");
    assert.equal(c2.story, "On a Lamplight night");
  });

  it("copes with trophies earned before stories were kept", () => {
    const old = shelf(catalog, [{ key: "a", unlockedAt: "2026-01-01T00:00:00Z", context: {}, earnedBy: null, matchId: null }], {});
    assert.equal(old.find((t) => t.key === "a")!.story, null);
  });
});
