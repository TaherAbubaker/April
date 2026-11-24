import assert from "node:assert/strict";
import { test } from "node:test";
import { facingLeft, isWalking, positionAt, visibleActivity } from "./motion.ts";
import type { Actor } from "./types.ts";

const base: Actor = {
  id: "a", roomId: "r", kind: "person", userId: "u", name: "", x: 200, y: 150, fromX: 100, fromY: 130,
  walkStartedAt: 1000, walkMs: 2000, faceLeft: false, activity: "idle", activityUntil: null, seatId: null, area: "home", seq: 1, updatedAt: 1000,
};

test("position interpolates linearly and clamps at both ends", () => {
  assert.deepEqual(positionAt(base, 0), { x: 100, y: 130 });
  assert.deepEqual(positionAt(base, 2000), { x: 150, y: 140 });
  assert.deepEqual(positionAt(base, 3000), { x: 200, y: 150 });
  assert.deepEqual(positionAt(base, 99999), { x: 200, y: 150 });
  assert.deepEqual(positionAt({ ...base, walkMs: 0 }, 1500), { x: 200, y: 150 });
});

test("two clients with different 'now' agree once offsets are applied", () => {
  const serverNow = 2400;
  const clientA = positionAt(base, serverNow + 0);
  const clientB = positionAt(base, 5000 - 2600); // device with a skewed clock, corrected by its offset
  assert.deepEqual(clientA, clientB);
});

test("walking window", () => {
  assert.equal(isWalking(base, 1500), true);
  assert.equal(isWalking(base, 3000), false);
  assert.equal(isWalking({ ...base, walkMs: 0 }, 1500), false);
});

test("timed activities expire back to idle; persistent ones stay", () => {
  const wave = { ...base, walkMs: 0, activity: "wave", activityUntil: 5000 };
  assert.equal(visibleActivity(wave, 4000), "wave");
  assert.equal(visibleActivity(wave, 5000), "idle");
  assert.equal(visibleActivity({ ...base, walkMs: 0, activity: "sit", activityUntil: null }, 9e9), "sit");
  assert.equal(visibleActivity({ ...wave, walkMs: 2000, walkStartedAt: 4000 }, 4500), "walk");
});

test("facing follows travel while walking, resting direction afterwards", () => {
  assert.equal(facingLeft(base, 1500), false);
  assert.equal(facingLeft({ ...base, x: 50 }, 1500), true);
  assert.equal(facingLeft({ ...base, x: 50, faceLeft: false }, 9999), false);
  assert.equal(facingLeft({ ...base, faceLeft: true }, 9999), true);
});
