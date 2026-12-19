import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SONG_ORDER, SONGS, chartFor, grade, applyHit, emptyTally, multiplier, stars, songLength, beatSec } from "./duet.ts";

describe("duet songs", () => {
  it("has six playable songs of 40 to 75 seconds", () => {
    assert.equal(SONGS.length, 6);
    for (const s of SONGS) {
      const len = songLength(s);
      assert.ok(len > 40 && len < 75, `${s.name} ${len}`);
      for (const part of [0, 1] as const) {
        const c = chartFor(s, part);
        assert.ok(c.length >= 60 && c.length <= 200, `${s.name} part ${part} has ${c.length} notes`);
      }
    }
  });
  it("is deterministic and uses all three lanes in both parts", () => {
    assert.deepEqual(chartFor(SONGS[0], 0), chartFor(SONGS[0], 0));
    for (const s of SONGS) for (const part of [0, 1] as const) {
      const lanes = new Set(chartFor(s, part).map((n) => n.lane));
      assert.equal(lanes.size, 3, `${s.name} part ${part}`);
    }
  });
  it("keeps notes apart enough to play and in order", () => {
    for (const s of SONGS) for (const part of [0, 1] as const) {
      const c = chartFor(s, part);
      for (let i = 1; i < c.length; i++) {
        assert.ok(c[i].at - c[i - 1].at >= beatSec(s) * 0.5 - 1e-9, `${s.name} p${part} #${i}`);
        assert.ok(c[i].at >= c[i - 1].at);
      }
    }
  });
  it("marks notes both of you play together", () => {
    const together = chartFor(SONGS[0], 0).filter((n) => n.duet).length;
    assert.ok(together > 10);
  });
  it("notes sit in a singable range", () => {
    for (const s of SONGS) for (const n of [...s.melody, ...s.harmony]) assert.ok(n.midi >= 40 && n.midi <= 96, `${s.name} ${n.midi}`);
  });
});

describe("duet scoring", () => {
  it("grades by timing", () => {
    assert.equal(grade(0.03), "perfect");
    assert.equal(grade(-0.1), "good");
    assert.equal(grade(0.3), "miss");
  });
  it("combos and harmony raise the multiplier; a miss resets", () => {
    assert.equal(multiplier(3, false), 1);
    assert.equal(multiplier(8, false), 2);
    assert.equal(multiplier(20, false), 3);
    assert.equal(multiplier(8, true), 3);
    assert.equal(multiplier(3, true), 1);
    let t = emptyTally();
    for (let i = 0; i < 10; i++) t = applyHit(t, "perfect", false);
    assert.equal(t.combo, 10);
    assert.equal(t.score, 7 * 100 + 3 * 200);
    t = applyHit(t, "miss", false);
    assert.equal(t.combo, 0);
    assert.equal(t.maxCombo, 10);
  });
  it("stars", () => {
    assert.equal(stars(95, 100), 3);
    assert.equal(stars(80, 100), 2);
    assert.equal(stars(60, 100), 1);
    assert.equal(stars(50, 100), 0);
  });
});

describe("duet unlock order", () => {
  it("lists every song once, easiest first, starting with Morning Walk", () => {
    assert.deepEqual([...SONG_ORDER].sort(), [0, 1, 2, 3, 4, 5]);
    assert.equal(SONGS[SONG_ORDER[0]].name, "Morning Walk");
    assert.equal(SONGS[SONG_ORDER[5]].name, "Fireworks");
  });
  it("gets harder along the chain: more notes a second", () => {
    const density = (i: number) => (SONGS[i].melody.length + SONGS[i].harmony.length) / songLength(SONGS[i]);
    assert.ok(density(SONG_ORDER[5]) > density(SONG_ORDER[0]));
  });
});
