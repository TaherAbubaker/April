import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LUDO_SAFE, LUDO_TRACK, SL_MAPS, ludoLegal, ludoPoint, ludoSteps, slCell, slJump, slWalk, snLegal } from "./boards.ts";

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
    assert.equal(slJump(0, 4), 14);
    assert.equal(slJump(0, 98), 78);
    assert.equal(slJump(0, 80), 100);
    assert.equal(slJump(0, 7), 7);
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
    assert.deepEqual(ludoLegal([-1, -1, -1, -1], 1), [0, 1, 2, 3]);
    assert.deepEqual(ludoLegal([-1, 5, 56, 57], 6), [0, 1]);
    assert.deepEqual(ludoLegal([55, 50, 57, -1], 2), [0, 1]);
  });
});


describe("Four Seasons legal cells", () => {
  const empty = ".".repeat(49);
  const put = (b: string, i: number, c: string) => b.slice(0, i) + c + b.slice(i + 1);
  it("spring and winter allow any empty cell", () => {
    assert.equal(snLegal(empty, 0, "a").length, 49);
    assert.equal(snLegal(put(empty, 3, "a"), 6, "b").length, 48);
  });
  it("summer must grow beside your own, unless there is no room", () => {
    const b = put(empty, 24, "a");
    assert.deepEqual(snLegal(b, 2, "a").sort((x, y) => x - y), [17, 23, 25, 31]);
    assert.equal(snLegal(empty, 2, "a").length, 49);
  });
  it("autumn picks one of theirs", () => {
    const b = put(put(empty, 1, "a"), 2, "b");
    assert.deepEqual(snLegal(b, 4, "a"), [2]);
    assert.deepEqual(snLegal(empty, 4, "a"), []);
  });
});

describe("Snakes and Ladders maps and walking", () => {
  it("every map is sound", () => {
    assert.equal(SL_MAPS.length, 3);
    for (const m of SL_MAPS) {
      const starts = new Set([...Object.keys(m.ladders), ...Object.keys(m.snakes)].map(Number));
      assert.equal(starts.size, Object.keys(m.ladders).length + Object.keys(m.snakes).length, `${m.name}: no square is both`);
      for (const [f, t] of Object.entries(m.ladders)) {
        assert.ok(t > Number(f) && t <= 100, `${m.name} ladder ${f}`);
        assert.ok(!starts.has(t) || t === 100, `${m.name} ladder ${f} lands on another jump`);
      }
      for (const [f, t] of Object.entries(m.snakes)) {
        assert.ok(t < Number(f) && t >= 1 && Number(f) < 100 + 1, `${m.name} snake ${f}`);
        assert.ok(!starts.has(t), `${m.name} snake ${f} lands on another jump`);
      }
    }
  });
  it("walks square by square, then up or down", () => {
    const plain = slWalk(0, 10, 3, "move");
    assert.equal(plain.length, 3);
    assert.ok(plain.every((p) => p.t === "step"));
    const up = slWalk(0, 1, 3, "ladder"); // 1 + 3 = 4, the 4 -> 14 ladder
    assert.equal(up.filter((p) => p.t === "step").length, 3);
    assert.ok(up.filter((p) => p.t === "climb").length >= 5);
    const down = slWalk(0, 12, 4, "snake"); // 16 -> 6
    assert.ok(down.filter((p) => p.t === "slide").length >= 10);
    assert.deepEqual(slWalk(0, 99, 5, "bounce"), []);
  });
  it("ludo steps", () => {
    assert.deepEqual(ludoSteps(3, 6), [4, 5, 6]);
    assert.deepEqual(ludoSteps(-1, 0), [0]);
    assert.deepEqual(ludoSteps(5, 5), []);
  });
});
