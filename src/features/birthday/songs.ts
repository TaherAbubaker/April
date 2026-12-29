/**
 * The Birthday Room jukebox: four short songs written as data, played by a small synthesiser (see synth.ts).
 * "Happy Birthday" is the traditional public-domain tune; the other three are original to April.
 * Pure functions only, so the timing can be tested.
 */

export type SongKey = "happy" | "waltz" | "confetti" | "lullaby";

export interface NoteEvent {
  /** Start, in beats from the start of the song. */
  t: number;
  /** Length in beats. */
  d: number;
  /** MIDI note numbers (more than one = a chord). */
  notes: number[];
  voice: "lead" | "bass";
}

export interface Song {
  key: SongKey;
  title: string;
  blurb: string;
  bpm: number;
  /** Total length in beats; the song loops after this. */
  beats: number;
  events: NoteEvent[];
}

const SEMITONE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C4" -> 60, "F#3" -> 54, "Bb2" -> 46. */
export function midi(name: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  return 12 * (Number(m[3]) + 1) + SEMITONE[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
}

/** "G4:.75 A4:1 r:1" -> lead events. */
function line(spec: string, voice: NoteEvent["voice"]): { events: NoteEvent[]; beats: number } {
  const events: NoteEvent[] = [];
  let t = 0;
  for (const token of spec.trim().split(/\s+/)) {
    const [what, len] = token.split(":");
    const d = Number(len);
    if (!Number.isFinite(d) || d <= 0) throw new Error(`bad length in ${token}`);
    if (what !== "r") events.push({ t, d, notes: what.split("+").map(midi), voice });
    t += d;
  }
  return { events, beats: t };
}

const CHORDS: Record<string, [string, string, string]> = {
  C: ["C3", "E3", "G3"],
  G: ["G2", "B2", "D3"],
  F: ["F2", "A2", "C3"],
  Am: ["A2", "C3", "E3"],
  Dm: ["D3", "F3", "A3"],
  Bb: ["Bb2", "D3", "F3"],
};

type Pattern = "waltz" | "stab" | "arp";

/** An accompaniment, one bar per chord. */
function accompany(chords: string[], pattern: Pattern): NoteEvent[] {
  const out: NoteEvent[] = [];
  let t = 0;
  const add = (d: number, notes: string[]) => {
    out.push({ t, d, notes: notes.map(midi), voice: "bass" });
    t += d;
  };
  for (const name of chords) {
    const [root, third, fifth] = CHORDS[name];
    if (pattern === "waltz") {
      add(1, [root]);
      add(1, [third, fifth]);
      add(1, [third, fifth]);
    } else if (pattern === "stab") {
      add(1, [root]);
      add(1, [third, fifth]);
      add(1, [root]);
      add(1, [third, fifth]);
    } else {
      const up = `${third[0]}${third[1] === "b" || third[1] === "#" ? third[1] : ""}${Number(third.slice(-1)) + 1}`;
      add(1, [root]);
      add(1, [fifth]);
      add(1, [up]);
      add(1, [fifth]);
    }
  }
  return out;
}

function build(key: SongKey, title: string, blurb: string, bpm: number, melody: string, chords: string[], pattern: Pattern, tail = 0): Song {
  const lead = line(melody, "lead");
  const bass = accompany(chords, pattern);
  const bassBeats = bass.reduce((m, e) => Math.max(m, e.t + e.d), 0);
  return { key, title, blurb, bpm, beats: Math.max(lead.beats, bassBeats) + tail, events: [...lead.events, ...bass] };
}

export const SONGS: Record<SongKey, Song> = {
  happy: build(
    "happy",
    "Happy Birthday",
    "The one everybody knows.",
    112,
    [
      "G4:.75 G4:.25 A4:1 G4:1 C5:1 B4:2",
      "G4:.75 G4:.25 A4:1 G4:1 D5:1 C5:2",
      "G4:.75 G4:.25 G5:1 E5:1 C5:1 B4:1 A4:1",
      "F5:.75 F5:.25 E5:1 C5:1 D5:1 C5:2",
    ].join(" "),
    ["C", "G", "G", "C", "C", "F", "F", "C"],
    "waltz",
    3,
  ),
  waltz: build(
    "waltz",
    "Candle Waltz",
    "Slow and glowing, for the cake.",
    96,
    [
      "A4:1 C5:1 E5:1  A5:2 G5:1  F5:1 A5:1 G5:.5 F5:.5  E5:3",
      "C5:1 E5:1 G5:1  C6:2 B5:1  A5:1 G5:1 D5:1  E5:3",
      "A4:1 C5:1 F5:1  A5:2 G5:1  E5:1 G5:1 C6:1  B5:2 G5:1",
      "D5:1 F5:1 A5:1  B5:2 A5:1  G5:1 E5:1 D5:1  A4:3",
    ].join(" "),
    ["Am", "Am", "F", "F", "C", "C", "G", "Am", "F", "F", "C", "C", "Dm", "G", "G", "Am"],
    "waltz",
  ),
  confetti: build(
    "confetti",
    "Confetti",
    "Bouncy, for when the flags go up.",
    126,
    [
      "G4:.5 E5:.5 G5:.5 E5:.5 D5:.5 C5:.5 D5:1",
      "E5:.5 G5:.5 A5:.5 G5:.5 E5:1 r:1",
      "A4:.5 C5:.5 D5:.5 E5:.5 G5:.5 E5:.5 D5:1",
      "C5:1 D5:.5 E5:.5 C5:2",
      "G4:.5 E5:.5 G5:.5 E5:.5 D5:.5 C5:.5 D5:1",
      "E5:.5 G5:.5 A5:.5 C6:.5 A5:1 G5:1",
      "A5:.5 G5:.5 E5:.5 D5:.5 E5:.5 G5:.5 A5:1",
      "G5:1 E5:1 C5:2",
    ].join(" "),
    ["C", "C", "Am", "C", "C", "F", "G", "C"],
    "stab",
  ),
  lullaby: build(
    "lullaby",
    "Slow Cake",
    "For the quiet part of the night.",
    66,
    [
      "A4:2 C5:2  D5:3 C5:1  D5:2 C5:1 Bb4:1  G4:1 C5:3",
      "A4:2 C5:2  F5:3 E5:1  D5:2 C5:1 Bb4:1  A4:4",
    ].join(" "),
    ["F", "Dm", "Bb", "C", "F", "Dm", "Bb", "F"],
    "arp",
  ),
};

export const SONG_ORDER: SongKey[] = ["happy", "waltz", "confetti", "lullaby"];

export function isSongKey(v: unknown): v is SongKey {
  return typeof v === "string" && v in SONGS;
}

export function songSeconds(song: Song): number {
  return (song.beats * 60) / song.bpm;
}

/**
 * Every note that starts in [fromSec, toSec) of a looping song, with its start time in seconds (relative to `fromSec`'s
 * clock, i.e. absolute song time, not wrapped) so the player can schedule it ahead of time.
 */
export function eventsBetween(song: Song, fromSec: number, toSec: number): Array<{ at: number; dur: number; notes: number[]; voice: NoteEvent["voice"] }> {
  const beat = 60 / song.bpm;
  const loop = song.beats * beat;
  const out: Array<{ at: number; dur: number; notes: number[]; voice: NoteEvent["voice"] }> = [];
  for (let n = Math.max(0, Math.floor(fromSec / loop)); n * loop < toSec; n++) {
    for (const e of song.events) {
      const at = n * loop + e.t * beat;
      if (at >= fromSec && at < toSec) out.push({ at, dur: e.d * beat, notes: e.notes, voice: e.voice });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Where a song should be (seconds since it started), given the server clock and when it was started. */
export function songClock(startedMs: number, serverNowMs: number): number {
  return Math.max(0, (serverNowMs - startedMs) / 1000);
}
