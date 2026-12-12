import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LANES, newRun, press, rowAt, step, speedAt, score } from "./runner.ts";

describe("runner course", () => {
  it("is the same for the same seed and different for another", () => {
    const a = Array.from({ length: 60 }, (_, i) => JSON.stringify(rowAt(12345, i + 1)));
    const b = Array.from({ length: 60 }, (_, i) => JSON.stringify(rowAt(12345, i + 1)));
    const c = Array.from({ length: 60 }, (_, i) => JSON.stringify(rowAt(999, i + 1)));
    assert.deepEqual(a, b);
    assert.notDeepEqual(a, c);
  });
  it("always leaves a way through (a free lane, or one action that clears every lane)", () => {
    for (const seed of [1, 7, 42, 2025, 1999999999]) {
      for (let r = 1; r < 400; r++) {
        const row = rowAt(seed, r);
        const free = row.obs.some((o) => o === 0);
        const allSame = row.obs.every((o) => o === row.obs[0] && (o === 1 || o === 2));
        assert.ok(free || allSame, `seed ${seed} row ${r} ${row.obs}`);
        assert.equal(row.obs.length, LANES);
      }
    }
  });
  it("starts gentle", () => {
    assert.deepEqual(rowAt(5, 1).obs, [0, 0, 0]);
    assert.deepEqual(rowAt(5, 2).obs, [0, 0, 0]);
  });
});

describe("runner physics", () => {
  const run = (seed: number, plan: (s: ReturnType<typeof newRun>) => void, seconds: number) => {
    const s = newRun();
    for (let t = 0; t < seconds * 60 && !s.over; t++) { plan(s); step(s, seed, 1 / 60); }
    return s;
  };
  it("speeds up and covers the distance", () => {
    assert.ok(speedAt(60) > speedAt(0));
    const s = run(3, () => {}, 2);
    assert.ok(s.dist > 15 && s.dist < 30);
  });
  it("a frame hitch cannot skip a row", () => {
    const seed = 77;
    const a = newRun(), b = newRun();
    for (let i = 0; i < 600; i++) step(a, seed, 1 / 60);
    for (let i = 0; i < 20; i++) step(b, seed, 0.5);
    assert.equal(a.nextRow, b.nextRow);
    assert.ok(Math.abs(a.hearts - b.hearts) <= 1);
  });
  it("hearts run out and the run ends; the clock also ends it", () => {
    const s = run(9, () => {}, 75);
    assert.ok(s.over);
    assert.ok(s.hearts <= 0 || s.time >= 75);
  });
  it("jumping clears a low barrier and sliding clears a bar", () => {
    // find a seed and row with an all-barrier row, then time the action
    for (const kind of [1, 2] as const) {
      let found = 0;
      for (let seed = 1; seed < 2000 && !found; seed++) for (let r = 3; r < 40; r++) if (rowAt(seed, r).obs.every((o) => o === kind)) { found = seed * 1000 + r; break; }
      assert.ok(found);
      const seed = Math.floor(found / 1000), r = found % 1000;
      for (const act of [false, true]) {
        const s = newRun();
        s.nextRow = r;
        s.dist = r * 10 - 2;
        s.time = 10;
        if (act) press(s, kind === 1 ? "jump" : "slide");
        if (act && kind === 1) s.jump = 0.2; // mid-jump, high enough
        const h = s.hearts;
        for (let i = 0; i < 18; i++) step(s, seed, 1 / 60);
        assert.equal(s.hearts, act ? h : h - 1, `kind ${kind} act ${act}`);
      }
    }
  });
  it("scores distance plus ten a coin", () => assert.equal(score(500.9, 7), 570));
});
