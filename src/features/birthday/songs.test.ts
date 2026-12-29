import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { eventsBetween, midi, SONGS, SONG_ORDER, songSeconds } from "./songs.ts";

describe("Birthday Room songs", () => {
  it("parses note names", () => {
    assert.equal(midi("C4"), 60);
    assert.equal(midi("A4"), 69);
    assert.equal(midi("Bb2"), 46);
    assert.equal(midi("F#3"), 54);
  });

  it("every song is a whole number of bars and has a melody and an accompaniment", () => {
    for (const key of SONG_ORDER) {
      const s = SONGS[key];
      assert.ok(s.events.some((e) => e.voice === "lead"), `${key} has no melody`);
      assert.ok(s.events.some((e) => e.voice === "bass"), `${key} has no accompaniment`);
      const last = Math.max(...s.events.map((e) => e.t + e.d));
      assert.ok(last <= s.beats + 1e-9, `${key} runs past its loop`);
      assert.ok(songSeconds(s) > 12 && songSeconds(s) < 90, `${key} is ${songSeconds(s)}s`);
    }
  });

  it("Happy Birthday is the right tune", () => {
    const lead = SONGS.happy.events.filter((e) => e.voice === "lead").map((e) => e.notes[0]);
    assert.deepEqual(lead.slice(0, 6), [67, 67, 69, 67, 72, 71]);
    assert.equal(lead.length, 25);
  });

  it("schedules each note once, and wraps round the loop", () => {
    const s = SONGS.confetti;
    const loop = songSeconds(s);
    const a = eventsBetween(s, 0, 1);
    const b = eventsBetween(s, 1, 2);
    assert.equal(a.length + b.length, eventsBetween(s, 0, 2).length);
    assert.equal(eventsBetween(s, 0, 1).length, eventsBetween(s, loop, loop + 1).length);
    assert.ok(eventsBetween(s, loop - 0.5, loop + 0.5).some((e) => e.at >= loop));
  });
});
