import test from "node:test";
import assert from "node:assert/strict";
import { clampVolume, formatTime, listeningIds } from "./format.ts";

test("formats time", () => {
  assert.equal(formatTime(0), "0:00");
  assert.equal(formatTime(113.4), "1:53");
  assert.equal(formatTime(NaN), "0:00");
  assert.equal(formatTime(-3), "0:00");
});

test("clamps volume", () => {
  assert.equal(clampVolume(2), 1);
  assert.equal(clampVolume(-1), 0);
  assert.equal(clampVolume(NaN), 0.6);
  assert.equal(clampVolume(0.3), 0.3);
});

test("finds who is listening from presence", () => {
  assert.deepEqual(listeningIds({ a: [{ listening: true }], b: [{ listening: false }], c: [{}] }), ["a"]);
  assert.deepEqual(listeningIds({ a: [{ listening: false }, { listening: true }] }), ["a"]);
});
