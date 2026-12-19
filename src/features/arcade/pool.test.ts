import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { simulate, aimGuide, cueSpotOk, R, W, H, type Balls } from "./pool.ts";

const rack = (): Balls => {
  const b: Balls = { "0": [200, 200] };
  let k = 0;
  const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
  for (let r = 0; r < 5; r++) for (let c = 0; c <= r; c++) b[String(order[k++])] = [560 + r * 19.6, 200 + (c - r / 2) * 22.6];
  return b;
};

describe("pool physics", () => {
  it("is deterministic: the same shot twice gives the same table", () => {
    const a = simulate(rack(), 1200, 40);
    const b = simulate(rack(), 1200, 40);
    assert.deepEqual(a.final, b.final);
    assert.deepEqual(a.pocketed, b.pocketed);
    assert.equal(a.first, b.first);
  });
  it("a break moves the rack, touches the front ball first, and everything comes to rest", () => {
    const r = simulate(rack(), 1400, 0);
    assert.equal(r.first, 1);
    assert.ok(r.steps < 240 * 14);
    const moved = Object.keys(r.final).filter((k) => k !== "0" && Math.abs(r.final[k][0] - rack()[k][0]) > 5);
    assert.ok(moved.length >= 5);
    for (const k of Object.keys(r.final)) assert.ok(r.final[k][0] >= R - 0.5 && r.final[k][0] <= W - R + 0.5 && r.final[k][1] >= R - 0.5 && r.final[k][1] <= H - R + 0.5, `ball ${k} on the cloth`);
    const last = r.frames[r.frames.length - 1].balls;
    for (const k of Object.keys(r.final)) assert.ok(Math.abs(last[k][0] - r.final[k][0]) < 0.06);
  });
  it("conserves the ball count: pocketed plus on the table is everything", () => {
    const r = simulate(rack(), 1500, 90);
    assert.equal(Object.keys(r.final).length + r.pocketed.length, 16);
  });
  it("a ball rolled at a corner pocket drops; a scratch removes the cue", () => {
    const b: Balls = { "0": [100, 100], "5": [300, 300] };
    const miss = simulate(b, 0, 600);
    assert.equal(miss.first, 0);
    const s = simulate({ "0": [60, 60] }, -300, -300);
    assert.deepEqual(s.pocketed, [0]);
    assert.ok(!("0" in s.final));
    const pot = simulate({ "0": [130, 130], "3": [90, 90] }, -400, -400);
    assert.deepEqual(pot.pocketed, [3]);
    assert.equal(pot.first, 3);
  });
  it("equal balls swap momentum in a head-on hit", () => {
    const r = simulate({ "0": [100, 200], "4": [300, 200] }, 500, 0);
    assert.ok(r.final["4"][0] > 300);
    assert.ok(Math.abs(r.final["0"][0] - 100) < 200);
  });
  it("aim guide finds the first ball", () => {
    const g = aimGuide(rack(), 1, 0);
    assert.equal(g.ball, 1);
    assert.ok(g.x > 400 && g.x < 560);
    assert.equal(aimGuide({ "0": [200, 200] }, 0, -1).ball, null);
  });
  it("cue placement rejects overlaps and the rails", () => {
    assert.equal(cueSpotOk(rack(), 100, 100), true);
    assert.equal(cueSpotOk(rack(), 565, 200), false);
    assert.equal(cueSpotOk(rack(), 2, 100), false);
  });
});

describe("pool feel", () => {
  it("a slow ball rolling into a pocket mouth still drops", () => {
    const r = simulate({ "0": [90, 90] }, -150, -150);
    assert.deepEqual(r.pocketed, [0]);
  });
  it("every ball stays on the cloth after a hard break", () => {
    const r = simulate(rack(), 1800, 0);
    for (const k of Object.keys(r.final)) {
      assert.ok(r.final[k][0] > 0 && r.final[k][0] < W && r.final[k][1] > 0 && r.final[k][1] < H);
    }
  });
});

describe("April's mode physics", () => {
  it("the white ball collects an orb it rolls over, and only that one", () => {
    const r = simulate({ "0": [200, 200] }, 600, 0, { orbs: [{ id: 1, x: 320, y: 200 }, { id: 2, x: 320, y: 300 }] });
    assert.deepEqual(r.got, [1]);
  });
  it("ghost: the white ball passes through the first ball and carries on", () => {
    const start: Balls = { "0": [200, 200], "1": [300, 200] };
    const at = (r: ReturnType<typeof simulate>, t: number) => r.frames.find((f) => f.t >= t)!.balls;
    const solid = simulate(start, 700, 0);
    const ghost = simulate(start, 700, 0, { ghost: true });
    assert.equal(ghost.first, 1);
    assert.ok(Math.abs(at(ghost, 0.3)["1"][0] - 300) < 0.5, "the ghosted ball is not moved");
    assert.ok(at(ghost, 0.3)["0"][0] > 330, "the white ball is through");
    assert.ok(at(solid, 0.3)["1"][0] > 330, "a normal hit does move it");
  });
  it("a hard hit sets the bomb off and blows nearby balls away; a gentle one does not", () => {
    const start: Balls = { "0": [200, 200], "9": [300, 200], "3": [330, 240] };
    const hard = simulate(start, 1300, 0, { bomb: 9 });
    assert.equal(hard.burst, 9);
    assert.ok(!("9" in hard.final));
    const soft = simulate(start, 260, 0, { bomb: 9 });
    assert.equal(soft.burst, 0);
  });
  it("bouncy cushions keep more speed, and spin is deterministic", () => {
    const railsOf = (o?: { bouncy: boolean }) => simulate({ "0": [300, 200] }, 540, 720, o).hits.filter((h) => h.kind === "rail").length;
    assert.ok(railsOf({ bouncy: true }) >= railsOf(), "the lively cushions keep it bouncing at least as long");
    const s1 = simulate(rack(), 1300, 30, { spin: [0.5, -0.5] });
    const s2 = simulate(rack(), 1300, 30, { spin: [0.5, -0.5] });
    assert.deepEqual(s1.final, s2.final);
  });
  it("a hot streak widens the pockets", () => {
    const start: Balls = { "0": [60, 40] };
    const plain = simulate(start, -150, -90);
    const wide = simulate(start, -150, -90, { pocketBonus: 6 });
    assert.ok(wide.pocketed.length >= plain.pocketed.length);
  });
});
