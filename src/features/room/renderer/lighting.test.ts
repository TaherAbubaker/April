import test from "node:test";
import assert from "node:assert/strict";
import { moonbeamStrength, roomTint } from "./lighting.ts";

test("lamp off at night is bluer than lamp on", () => {
  const on = roomTint({ darkness: 0.5, lamp: 1, season: "summer", weather: "clear" });
  const off = roomTint({ darkness: 0.5, lamp: 0, season: "summer", weather: "clear" });
  assert.ok(off[2] - off[0] > on[2] - on[0], "blue share rises");
});

test("the lamp changes nothing in daylight", () => {
  const on = roomTint({ darkness: 0, lamp: 1, season: "summer", weather: "clear" });
  const off = roomTint({ darkness: 0, lamp: 0, season: "summer", weather: "clear" });
  assert.deepEqual(on, off);
});

test("moonbeam needs night, grows when the lamp is off, and is dimmed by cloud", () => {
  const base = { darkness: 0.5, lamp: 0, weather: "clear" as const, moonLit: 1 };
  assert.equal(moonbeamStrength({ ...base, darkness: 0.05 }), 0);
  assert.ok(moonbeamStrength(base) > moonbeamStrength({ ...base, lamp: 1 }) * 3);
  assert.ok(moonbeamStrength({ ...base, weather: "rain" }) < moonbeamStrength(base));
  assert.ok(moonbeamStrength({ ...base, moonLit: 0 }) < moonbeamStrength(base));
});
