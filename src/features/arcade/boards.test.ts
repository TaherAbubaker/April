import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LUDO_SAFE, LUDO_TRACK, ludoLegal, ludoPoint, slCell, slJump } from "./boards.ts";

describe("Snakes and Ladders board", () => {
  it("numbers squares in a snaking path", () => {
    assert.deepEqual(slCell(1), { x: 0, y: 9 });
    assert.deepEqual(slCell(10), { x: 9, y: 9 });
    assert.deepEqual(slCell(11), { x: 9, y: 8 });
    assert.deepEqual(slCell(100), { x: 0, y: 0 });
    const seen = new Set(Array.from({ length: 100 }, (_, i) => `${slCell(i + 1).x},${slCell(i + 1).y}`));
    assert.equal(seen.size, 100);
  });
  it("jumps match the database", () => {
    assert.equal(slJump(4), 14);
    assert.equal(slJump(98), 78);
    assert.equal(slJump(80), 100);
    assert.equal(slJump(7), 7);
  });
});

describe("Ludo board", () => {
  it("has 52 distinct track squares that form a loop", () => {
    assert.equal(LUDO_TRACK.length, 52);
    assert.equal(new Set(LUDO_TRACK.map((c) => `${c.x},${c.y}`)).size, 52);
    for (let i = 0; i < 52; i++) {
      const a = LUDO_TRACK[i], b = LUDO_TRACK[(i + 1) % 52];
      assert.ok(Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1, `gap after ${i}`);
    }
  });
  it("the second player's route is the first turned half way round", () => {
    for (let i = 0; i < 52; i++) {
      const a = LUDO_TRACK[i], b = LUDO_TRACK[(i + 26) % 52];
      assert.deepEqual({ x: 14 - a.x, y: 14 - a.y }, b);
    }
    for (const s of LUDO_SAFE) assert.ok(LUDO_SAFE.includes((s + 26) % 52));
  });
  it("places tokens in the yard, on the track, in the home column", () => {
    assert.deepEqual(ludoPoint(0, 0, 0), { x: 6, y: 14 });
    assert.deepEqual(ludoPoint(1, 0, 0), { x: 8, y: 0 });
    assert.deepEqual(ludoPoint(0, 51, 0), { x: 7, y: 14 });
    assert.deepEqual(ludoPoint(0, 52, 0), { x: 7, y: 13 });
    assert.deepEqual(ludoPoint(1, 57, 0), { x: 7, y: 6 }.x === 7 ? { x: 7, y: 6 } : { x: 0, y: 0 });
    assert.ok(ludoPoint(0, -1, 3).x > 0);
  });
  it("legal moves follow the rules", () => {
    assert.deepEqual(ludoLegal([-1, -1, -1, -1], 3), []);
    assert.deepEqual(ludoLegal([-1, 5, 56, 57], 6), [0, 1]);
    assert.deepEqual(ludoLegal([55, 50, 57, -1], 2), [0, 1]);
  });
});
