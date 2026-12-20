import test from "node:test";
import assert from "node:assert/strict";
import { KIND_NAMES, STEP_MS, FLASH_MS, isAgreed, litFlash, meaningLabel, nightNotes, revealText, sortCodes, lampsFor } from "./harbor.ts";

test("meaning labels read like the Codebook", () => {
  assert.equal(meaningLabel("k1"), "Ferry");
  assert.equal(meaningLabel("k2:oil"), "Cargo ship, low on oil");
  assert.equal(meaningLabel("k0:water"), "Fishing boat, taking water");
  assert.equal(meaningLabel("ghost"), "a ghost ship");
  assert.equal(KIND_NAMES.length, 6);
});

test("a code is agreed after two hits that outnumber the misses", () => {
  assert.equal(isAgreed({ hits: 1, misses: 0 }), false);
  assert.equal(isAgreed({ hits: 2, misses: 0 }), true);
  assert.equal(isAgreed({ hits: 2, misses: 2 }), false);
  const sorted = sortCodes([
    { signal: "rr", meaning: "k0", hits: 1, misses: 0, name: null, first_at: "" },
    { signal: "a", meaning: "k1", hits: 3, misses: 0, name: null, first_at: "" },
  ]);
  assert.equal(sorted[0].signal, "a");
});

test("flashes light one at a time", () => {
  assert.equal(litFlash(-5, 3), -1);
  assert.equal(litFlash(10, 3), 0);
  assert.equal(litFlash(FLASH_MS + 10, 3), -1);
  assert.equal(litFlash(STEP_MS + 10, 3), 1);
  assert.equal(litFlash(STEP_MS * 3 + 10, 3), -1);
});

test("reveal lines say what happened", () => {
  const base = { ship: 0, kind: 1, trouble: 0, ghost: false, ok: true, timeout: false, signal: "aa", chosen: { kind: 1, buoy: false, bell: false } };
  assert.match(revealText(base), /Safe in port/);
  assert.match(revealText({ ...base, ok: false, chosen: { kind: 0, buoy: false, bell: false } }), /fish quay/);
  assert.match(revealText({ ...base, ok: false, timeout: true }), /fog/);
  assert.match(revealText({ ...base, ok: false, trouble: 2 }), /bell/);
  assert.match(revealText({ ...base, ghost: true, ok: true, chosen: { kind: -1, buoy: false, bell: false } }), /ghost/);
});

test("nights ask for new things and the palette grows", () => {
  assert.equal(nightNotes({ night: 1, kinds: 3, trouble: false, ghosts: false, palette: "art", secs: 14 }).length, 2);
  assert.ok(nightNotes({ night: 5, kinds: 6, trouble: true, ghosts: true, palette: "artw", secs: 10 }).length >= 5);
  assert.equal(lampsFor("art").length, 3);
  assert.equal(lampsFor("artw").length, 4);
});

import { BEATS, beatOf, languageAge, lighthouseOf, MOD_LINES } from "./harbor.ts";

test("story beats wrap and a plain night has none", () => {
  assert.equal(beatOf(null), null);
  assert.equal(beatOf(0)?.title, BEATS[0].title);
  assert.equal(beatOf(6)?.title, BEATS[0].title);
  assert.ok(BEATS.every((b) => b.open && b.dawn));
});

test("the lighthouse grows with ships guided", () => {
  assert.equal(lighthouseOf(0).rank.name, "Lamp keepers");
  assert.equal(lighthouseOf(24).toNext, 1);
  assert.equal(lighthouseOf(25).rank.name, "Little Beacon");
  assert.equal(lighthouseOf(999).next, null);
});

test("the language's age counts whole days", () => {
  const now = Date.parse("2026-12-20T12:00:00Z");
  assert.equal(languageAge(null, now), 0);
  assert.equal(languageAge("2026-12-17T00:00:00Z", now), 3);
  assert.equal(languageAge("2027-01-01T00:00:00Z", now), 0);
});

test("silent and trust nights announce themselves in the huddle notes", () => {
  const base = { night: 3, kinds: 6, trouble: true, ghosts: false, palette: "art" as const, secs: 13 };
  assert.ok(nightNotes({ ...base, mod: "silent" }).some((n) => n === MOD_LINES.silent));
  assert.ok(nightNotes({ ...base, mod: "trust" }).some((n) => n === MOD_LINES.trust));
  assert.equal(nightNotes({ ...base, mod: "none" }).length, nightNotes(base).length);
});
