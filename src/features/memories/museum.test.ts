import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { exhibitSignature, firstFreeSlot, slotOfTrophy, toExhibits, type ExhibitRow } from "./museum.ts";

const row = (slot: string, trophyKey: string): ExhibitRow => ({ slot, kind: "trophy", memoryId: null, trophyKey });

describe("museum helpers", () => {
  it("finds the first free cabinet slot and fills up", () => {
    const rows = [row("cabinet-1", "a"), row("cabinet-3", "b")];
    assert.equal(firstFreeSlot(toExhibits(rows)), "cabinet-2");
    const full = ["a", "b", "c", "d", "e", "f"].map((k, i) => row(`cabinet-${i + 1}`, k));
    assert.equal(firstFreeSlot(toExhibits(full)), null);
  });
  it("knows where a trophy sits", () => {
    const ex = toExhibits([row("cabinet-4", "first-game")]);
    assert.equal(slotOfTrophy(ex, "first-game"), "cabinet-4");
    assert.equal(slotOfTrophy(ex, "nope"), null);
  });
  it("signature ignores order", () => {
    const a = [row("cabinet-1", "a"), row("cabinet-2", "b")];
    assert.equal(exhibitSignature(a), exhibitSignature([...a].reverse()));
    assert.notEqual(exhibitSignature(a), exhibitSignature([a[0]]));
  });
});
