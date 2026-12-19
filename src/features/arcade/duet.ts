/**
 * Duet: three short songs, written as chord progressions and rhythms. Each song makes two parts (melody and harmony).
 * The playable notes ARE the song: the chart is read straight from the notes the synth plays, with the lane picked
 * by how high each note is inside its part. Deterministic, no randomness at play time.
 */
import { rand } from "./runner.ts";

export interface Note { t: number; d: number; midi: number } // t, d in beats
export interface Song {
  name: string;
  blurb: string;
  bpm: number;
  bars: number;
  /** Chord roots (midi, low) and quality per bar, repeating. */
  prog: { root: number; minor: boolean }[];
  melody: Note[];
  harmony: Note[];
}
export interface ChartNote { at: number; lane: 0 | 1 | 2; midi: number; dur: number; duet: boolean } // at, dur in seconds

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];

const RHYTHMS: number[][] = [
  [1, 1, 1, 1],
  [1.5, 0.5, 1, 1],
  [0.5, 0.5, 1, 0.5, 0.5, 1],
  [2, 1, 1],
  [1, 0.5, 0.5, 1, 1],
  [0.5, 0.5, 0.5, 0.5, 1, 1],
  [1, 1, 2],
  [0.5, 1, 0.5, 1, 1],
];
const SLOW: number[][] = [[2, 2], [1, 1, 2], [2, 1, 1], [3, 1], [1, 3]];

interface Spec { name: string; blurb: string; bpm: number; tonic: number; minor: boolean; prog: number[]; bars: number; seed: number; mel: number[]; har: number[] }
const SPECS: Spec[] = [
  { name: "Morning Walk", blurb: "Easy and bright. A song for the sofa.", bpm: 100, tonic: 60, minor: false, prog: [0, 4, 5, 3], bars: 24, seed: 11, mel: [0, 1, 2, 4, 7], har: [3, 4] },
  { name: "Rainy Window", blurb: "Slow and tender, with room to breathe.", bpm: 84, tonic: 57, minor: true, prog: [0, 5, 2, 6], bars: 22, seed: 29, mel: [3, 4, 7], har: [3, 4] },
  { name: "Dance Floor", blurb: "Quick and bouncy. Stay together!", bpm: 118, tonic: 67, minor: false, prog: [0, 3, 4, 3], bars: 26, seed: 47, mel: [0, 1, 5, 7, 2, 4], har: [1, 5, 4] },
  { name: "Sunday Drive", blurb: "Windows down, an easy groove.", bpm: 108, tonic: 62, minor: false, prog: [0, 3, 4, 0], bars: 24, seed: 61, mel: [0, 2, 4, 7], har: [3, 4] },
  { name: "Midnight Call", blurb: "Busier, and a little bittersweet.", bpm: 96, tonic: 59, minor: true, prog: [0, 3, 5, 4], bars: 28, seed: 73, mel: [0, 2, 3, 4, 7, 5], har: [1, 3, 4] },
  { name: "Fireworks", blurb: "Fast. Everything at once. Hold on to each other.", bpm: 132, tonic: 64, minor: false, prog: [0, 4, 5, 3, 0, 4, 3, 4], bars: 30, seed: 89, mel: [0, 1, 2, 4, 5, 7], har: [1, 5, 4] },
];

/** The order the songs open in (indexes into SONGS). The database uses the same order. Landing 60% together opens the next. */
export const SONG_ORDER = [0, 1, 3, 2, 4, 5];
export const UNLOCK_PCT = 60;
export const TIER = ["Easy", "Gentle", "Bouncy", "Easy+", "Busy", "Fast"]; // by song index

function compose(sp: Spec): Song {
  const scale = sp.minor ? MINOR : MAJOR;
  const deg = (d: number, oct: number) => sp.tonic + scale[((d % 7) + 7) % 7] + 12 * (Math.floor(d / 7) + oct);
  const prog = sp.prog.map((d) => ({ root: deg(d, -1), minor: sp.minor ? d !== 2 && d !== 5 && d !== 6 : d === 1 || d === 2 || d === 5 }));
  const melody: Note[] = [];
  const harmony: Note[] = [];
  let md = 4 + (sp.minor ? 0 : 2); // melody degree wanders
  let hd = 2;
  for (let bar = 0; bar < sp.bars; bar++) {
    const chord = sp.prog[bar % sp.prog.length];
    const intro = bar < 2;
    const tail = bar >= sp.bars - 2;
    const rhy = (tail || intro ? SLOW : RHYTHMS)[Math.floor(rand(sp.seed, bar, 1) * (tail || intro ? SLOW.length : RHYTHMS.length))];
    const hrhy = bar % 4 === 3 ? SLOW[Math.floor(rand(sp.seed, bar, 2) * SLOW.length)] : bar % 2 ? [2, 2] : [1, 1, 1, 1];
    let t = bar * 4;
    for (const d of rhy) {
      const strong = (t - bar * 4) % 2 === 0;
      if (strong) md = chord + sp.mel[Math.floor(rand(sp.seed, bar, t * 4 + 3) * sp.mel.length)] + 7;
      else md += rand(sp.seed, bar, t * 4 + 4) < 0.5 ? 1 : -1;
      md = Math.max(chord + 4, Math.min(chord + 13, md));
      melody.push({ t, d: d * 0.95, midi: deg(md, 0) });
      t += d;
    }
    t = bar * 4;
    for (const d of hrhy) {
      hd = chord + sp.har[Math.floor(rand(sp.seed, bar, t * 4 + 7) * sp.har.length)] + (rand(sp.seed, bar, t * 4 + 8) < 0.4 ? 0 : 7) - 7 + 7;
      hd = Math.max(chord + 0, Math.min(chord + 9, hd));
      harmony.push({ t, d: d * 0.9, midi: deg(hd, -1) + 12 });
      t += d;
    }
  }
  return { name: sp.name, blurb: sp.blurb, bpm: sp.bpm, bars: sp.bars, prog, melody, harmony };
}

export const SONGS: Song[] = SPECS.map(compose);

export const beatSec = (s: Song) => 60 / s.bpm;
export const songLength = (s: Song) => s.bars * 4 * beatSec(s);
export const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** The chart for one part: lanes by pitch (lowest third, middle, highest third of that part's own notes). */
export function chartFor(song: Song, part: 0 | 1): ChartNote[] {
  const notes = part === 0 ? song.melody : song.harmony;
  const other = part === 0 ? song.harmony : song.melody;
  const sorted = notes.map((n) => n.midi).sort((a, b) => a - b);
  const lo = sorted[Math.floor(sorted.length / 3)];
  const hi = sorted[Math.floor((sorted.length * 2) / 3)];
  const b = beatSec(song);
  const otherTimes = new Set(other.map((n) => Math.round(n.t * 4)));
  return notes.map((n) => ({
    at: n.t * b,
    dur: n.d * b,
    midi: n.midi,
    lane: (n.midi < lo ? 0 : n.midi < hi ? 1 : 2) as 0 | 1 | 2,
    duet: otherTimes.has(Math.round(n.t * 4)),
  }));
}

export type Grade = "perfect" | "good" | "miss";
export const WINDOW = { perfect: 0.075, good: 0.15 };
export const FALL_S = 1.7;

export function grade(dt: number): Grade {
  const a = Math.abs(dt);
  return a <= WINDOW.perfect ? "perfect" : a <= WINDOW.good ? "good" : "miss";
}

export interface Tally { score: number; combo: number; maxCombo: number; hits: number; perfect: number; miss: number }
export const emptyTally = (): Tally => ({ score: 0, combo: 0, maxCombo: 0, hits: 0, perfect: 0, miss: 0 });

/** Combo steps: x1, x2 at 8, x3 at 20. Harmony: while your partner also has a streak of 8+, every point counts one more. */
export const multiplier = (combo: number, partnerStreak: boolean) => (combo >= 20 ? 3 : combo >= 8 ? 2 : 1) + (partnerStreak && combo >= 8 ? 1 : 0);

export function applyHit(t: Tally, g: Grade, partnerStreak: boolean): Tally {
  if (g === "miss") return { ...t, combo: 0, miss: t.miss + 1 };
  const combo = t.combo + 1;
  return {
    score: t.score + (g === "perfect" ? 100 : 60) * multiplier(combo, partnerStreak),
    combo,
    maxCombo: Math.max(t.maxCombo, combo),
    hits: t.hits + 1,
    perfect: t.perfect + (g === "perfect" ? 1 : 0),
    miss: t.miss,
  };
}

/** 0..3 stars from how much of the song the two of you landed together. */
export function stars(hits: number, total: number): number {
  const r = total ? hits / total : 0;
  return r >= 0.92 ? 3 : r >= 0.78 ? 2 : r >= 0.6 ? 1 : 0;
}
