/** Mirror Pond: the schedule, the sampling and the little rules that run in the browser. The score is the server's. */

import { synth } from "./sfx.ts";

export type ActKey = "f1" | "f2" | "t" | "s";
export const ACTS: { key: ActKey; secs: number; name: string }[] = [
  { key: "f1", secs: 20, name: "Follow" },
  { key: "f2", secs: 20, name: "Follow again" },
  { key: "t", secs: 40, name: "Together" },
  { key: "s", secs: 40, name: "Strings" },
];
export const SAMPLE_MS = 200;
export const TOTAL_MS = ACTS.reduce((n, a) => n + a.secs * 1000, 0);
export const SAMPLES: Record<ActKey, number> = { f1: 100, f2: 100, t: 200, s: 200 };

export interface ActNow {
  /** -1 before the start, 0..3 during an act, 4 when all four are over. */
  act: number;
  /** milliseconds into this act */
  into: number;
  /** milliseconds left in this act */
  left: number;
}

/** Where the four acts are, given the milliseconds since the start (negative while counting down). */
export function actAt(elapsed: number): ActNow {
  if (elapsed < 0) return { act: -1, into: 0, left: -elapsed };
  let start = 0;
  for (let i = 0; i < ACTS.length; i++) {
    const len = ACTS[i].secs * 1000;
    if (elapsed < start + len) return { act: i, into: elapsed - start, left: start + len - elapsed };
    start += len;
  }
  return { act: 4, into: 0, left: 0 };
}

export type Trail = Record<ActKey, [number, number][]>;
export const emptyTrail = (): Trail => ({ f1: [], f2: [], t: [], s: [] });

/** Make every act exactly as long as it should be: a reload or a slow tab leaves gaps, so fill them from the neighbours. */
export function finishTrail(t: Trail): Trail {
  const out = emptyTrail();
  (Object.keys(SAMPLES) as ActKey[]).forEach((k) => {
    const src = t[k];
    const fill: [number, number] = src.length ? src[src.length - 1] : [50, 50];
    out[k] = Array.from({ length: SAMPLES[k] }, (_, i) => {
      const p = src[i] ?? fill;
      return [Math.round(Math.max(0, Math.min(100, p[0]))), Math.round(Math.max(0, Math.min(100, p[1])))];
    });
  });
  return out;
}

export const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Five notes, left to right: a pentatonic scale, so any two of them sound good together. */
export const NOTES = [261.63, 293.66, 329.63, 392.0, 440.0];
export const noteOf = (x: number) => Math.min(4, Math.max(0, Math.floor(x / 20)));

/** One soft, held voice. Left and right choose the note, up and down the volume. */
export function openVoice(): { set(x: number, y: number, on: boolean): void; stop(): void } | null {
  const c = synth.ctx();
  if (!c) return null;
  const osc = c.createOscillator();
  const osc2 = c.createOscillator();
  const gain = c.createGain();
  osc.type = "sine";
  osc2.type = "triangle";
  osc.frequency.value = NOTES[2];
  osc2.frequency.value = NOTES[2] * 2;
  gain.gain.value = 0;
  const mix = c.createGain();
  mix.gain.value = 0.35;
  osc.connect(gain);
  osc2.connect(mix).connect(gain);
  gain.connect(c.destination);
  osc.start();
  osc2.start();
  return {
    set(x, y, on) {
      const f = NOTES[noteOf(x)];
      const t = c.currentTime;
      osc.frequency.setTargetAtTime(f, t, 0.03);
      osc2.frequency.setTargetAtTime(f * 2, t, 0.03);
      gain.gain.setTargetAtTime(on ? 0.03 + 0.1 * (1 - y / 100) : 0, t, 0.08);
    },
    stop() {
      const t = c.currentTime;
      gain.gain.setTargetAtTime(0, t, 0.05);
      window.setTimeout(() => {
        try { osc.stop(); osc2.stop(); } catch { /* already stopped */ }
      }, 400);
    },
  };
}

/** A little chime, used when two fireflies find each other. */
export function chime(note: number) {
  const c = synth.ctx();
  if (!c) return;
  const t = c.currentTime;
  synth.tone(c, t, NOTES[note % 5] * 2, 0.5, "sine", 0.07);
  synth.tone(c, t + 0.08, NOTES[(note + 2) % 5] * 2, 0.5, "sine", 0.05);
}

/** Ask the server what time it is a few times and keep the quickest answer. Returns (server time - this clock) in ms. */
export async function measureOffset(ask: () => Promise<number | null>): Promise<number> {
  let best: { rtt: number; off: number } | null = null;
  for (let i = 0; i < 5; i++) {
    const t0 = Date.now();
    const s = await ask();
    const t1 = Date.now();
    if (s == null) continue;
    const rtt = t1 - t0;
    const off = s + rtt / 2 - t1;
    if (!best || rtt < best.rtt) best = { rtt, off };
  }
  return best ? best.off : 0;
}
