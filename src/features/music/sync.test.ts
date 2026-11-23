import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { needsCorrection, positionAt, stepTrack, unlockedTracks, type Track } from "./sync.ts";

const tracks: Track[] = [1, 2, 3, 4].map((n) => ({ key: `s${n}`, title: `Song ${n}`, file: `/a${n}.mp3`, minLevel: n, sort: n }));

describe("shared jukebox", () => {
  it("a playing song moves on with the clock, a paused one stays put", () => {
    assert.equal(positionAt({ track: "s1", playing: true, pos: 10, at: 1000 }, 4000), 13);
    assert.equal(positionAt({ track: "s1", playing: false, pos: 10, at: 1000 }, 99_000), 10);
  });
  it("never goes before the start if clocks disagree slightly", () => {
    assert.equal(positionAt({ track: "s1", playing: true, pos: 0, at: 5000 }, 4000), 0);
  });
  it("only corrects real drift", () => {
    assert.equal(needsCorrection(10, 10.8), false);
    assert.equal(needsCorrection(10, 12), true);
    assert.equal(needsCorrection(12, 10), true);
  });
  it("lists only unlocked songs, in order", () => {
    assert.deepEqual(unlockedTracks(tracks, 2).map((t) => t.key), ["s1", "s2"]);
  });
  it("next and previous wrap round the unlocked songs", () => {
    assert.equal(stepTrack(tracks, 3, "s3", 1)?.key, "s1");
    assert.equal(stepTrack(tracks, 3, "s1", -1)?.key, "s3");
    assert.equal(stepTrack(tracks, 1, "s1", 1)?.key, "s1");
    assert.equal(stepTrack(tracks, 3, "gone", 1)?.key, "s1");
    assert.equal(stepTrack([], 3, "s1", 1), null);
  });
});
