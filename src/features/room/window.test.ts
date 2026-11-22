import test from "node:test";
import assert from "node:assert/strict";
import { moonPhase, timeOfDayLabel } from "./window.ts";

test("moon phase matches known dates", () => {
  assert.equal(moonPhase(new Date("2000-01-06T18:14:00Z")).name, "New moon");
  assert.equal(moonPhase(new Date("2000-01-21T04:40:00Z")).name, "Full moon"); // full moon 2000-01-21
  assert.ok(moonPhase(new Date("2024-04-08T18:21:00Z")).lit < 0.05); // total eclipse = new moon
});

test("time of day labels", () => {
  assert.equal(timeOfDayLabel(7), "Early morning");
  assert.equal(timeOfDayLabel(23), "Night");
});
