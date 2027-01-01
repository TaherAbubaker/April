/**
 * The Birthday Room jukebox plays one song: the recording Taher made for Dua (public/audio/birthday-song.wav).
 * It loops. Both of you hear the same moment of it because the position comes from the server clock.
 */
export const SONG_KEY = "ours";
export const SONG_TITLE = "Our song";
export const SONG_BLURB = "Made for Dua. It loops, and you both hear the same moment.";
export const SONG_URL = "/audio/birthday-song.wav";

export const isSongKey = (k: unknown): k is typeof SONG_KEY => k === SONG_KEY;

/** Where in the looping song (seconds) it should be right now, given when it started on the server clock. */
export function loopPosition(startedMs: number, serverNowMs: number, lengthSec: number): number {
  if (!(lengthSec > 0)) return 0;
  const elapsed = Math.max(0, (serverNowMs - startedMs) / 1000);
  return elapsed % lengthSec;
}

/** Smallest distance between two positions on the loop. */
export function loopDrift(a: number, b: number, lengthSec: number): number {
  const d = Math.abs(a - b) % lengthSec;
  return Math.min(d, lengthSec - d);
}
