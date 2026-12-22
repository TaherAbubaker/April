import test from "node:test";
import assert from "node:assert/strict";
import { ACTS, SAMPLES, TOTAL_MS, actAt, emptyTrail, finishTrail, noteOf } from "./pond.ts";

test("the four acts add up to two minutes and the sample counts match", () => {
  assert.equal(TOTAL_MS, 120000);
  assert.deepEqual(ACTS.map((a) => (a.secs * 1000) / 200), [SAMPLES.f1, SAMPLES.f2, SAMPLES.t, SAMPLES.s]);
});

test("actAt finds the act for any moment", () => {
  assert.equal(actAt(-3000).act, -1);
  assert.equal(actAt(0).act, 0);
  assert.equal(actAt(19999).act, 0);
  assert.equal(actAt(20000).act, 1);
  assert.equal(actAt(40000).act, 2);
  assert.equal(actAt(80000).act, 3);
  assert.equal(actAt(119999).left, 1);
  assert.equal(actAt(120000).act, 4);
});

test("finishTrail fills gaps, clamps and rounds so the server accepts it", () => {
  const t = emptyTrail();
  t.f1 = [[10.4, 200], [-5, 50]];
  const out = finishTrail(t);
  assert.equal(out.f1.length, 100);
  assert.deepEqual(out.f1[0], [10, 100]);
  assert.deepEqual(out.f1[1], [0, 50]);
  assert.deepEqual(out.f1[99], [0, 50]);
  assert.deepEqual(out.s[0], [50, 50]);
  assert.equal(out.t.length, 200);
});

test("the note comes from the left-right position", () => {
  assert.equal(noteOf(0), 0);
  assert.equal(noteOf(39), 1);
  assert.equal(noteOf(100), 4);
});
