import test from "node:test";
import assert from "node:assert/strict";
import { ambienceAt, resolveAmbience, BLOCK_MS, seasonOf, WEATHER_ODDS, weatherFor, type Season } from "./ambience.ts";

test("seasons follow the calendar (northern hemisphere)", () => {
  const at = (m: number) => seasonOf(new Date(Date.UTC(2026, m, 15)));
  assert.deepEqual([11, 0, 1, 2, 4, 5, 7, 8, 10].map(at), ["winter", "winter", "winter", "spring", "spring", "summer", "summer", "autumn", "autumn"]);
});

test("weather is deterministic and constant within a three-hour block", () => {
  const start = Math.floor(Date.UTC(2026, 11, 3, 12) / BLOCK_MS) * BLOCK_MS;
  const a = ambienceAt(new Date(start));
  assert.deepEqual(ambienceAt(new Date(start + BLOCK_MS - 1)), a);
  assert.deepEqual(ambienceAt(new Date(start)), a);
});

test("odds rows sum to one", () => {
  for (const rows of Object.values(WEATHER_ODDS)) assert.ok(Math.abs(rows.reduce((s, [, p]) => s + p, 0) - 1) < 1e-9);
});

test("over a year the weather matches each season's character", () => {
  const tally: Record<Season, Record<string, number>> = { winter: {}, spring: {}, summer: {}, autumn: {} };
  const year = Date.UTC(2026, 0, 1);
  for (let b = 0; b < (365 * 24 * 3600 * 1000) / BLOCK_MS; b++) {
    const d = new Date(year + b * BLOCK_MS);
    const t = tally[seasonOf(d)];
    t[weatherFor(d)] = (t[weatherFor(d)] ?? 0) + 1;
  }
  const share = (s: Season, w: string) => (tally[s][w] ?? 0) / Object.values(tally[s]).reduce((a, b) => a + b, 0);
  assert.ok(share("winter", "rain") + share("winter", "snow") > 0.45, "winter is often wet");
  assert.ok(share("winter", "snow") > 0.12);
  assert.ok(share("summer", "clear") > 0.7, "summer is sunny");
  assert.equal(tally.summer.rain ?? 0, 0);
  assert.equal(tally.summer.snow ?? 0, 0);
  assert.equal(tally.spring.snow ?? 0, 0);
  assert.equal(tally.autumn.snow ?? 0, 0);
});

test("overrides never replace real values with undefined or junk", () => {
  const d = new Date(Date.UTC(2026, 10, 21, 12));
  const real = ambienceAt(d);
  assert.deepEqual(resolveAmbience(d), real);
  assert.deepEqual(resolveAmbience(d, { season: undefined, weather: undefined }), real);
  assert.deepEqual(resolveAmbience(d, { season: null, weather: "nonsense" }), real);
  assert.deepEqual(resolveAmbience(d, { season: "summer", weather: "snow" }), { season: "summer", weather: "snow" });
});
