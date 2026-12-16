/** Tiny synthesized game sounds (Web Audio), no files. Quiet, short, and off if the person switched sounds off. */

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
/** When set, tone() and click() play into this node (so a game can mute everything it scheduled at once). */
let bus: AudioNode | null = null;

export function sfxOn(): boolean {
  try {
    return globalThis.localStorage?.getItem("april.sfx") !== "off";
  } catch {
    return true;
  }
}

function audio(): AudioContext | null {
  if (typeof window === "undefined" || !sfxOn()) return null;
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function noiseBuffer(c: AudioContext): AudioBuffer {
  if (!noise) {
    noise = c.createBuffer(1, Math.floor(c.sampleRate * 0.25), c.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noise;
}

function tone(c: AudioContext, t: number, freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus ?? c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function click(c: AudioContext, t: number, freq: number, vol: number) {
  const s = c.createBufferSource();
  s.buffer = noiseBuffer(c);
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = freq;
  f.Q.value = 3;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  s.connect(f).connect(g).connect(bus ?? c.destination);
  s.start(t);
  s.stop(t + 0.06);
}

const play = (fn: (c: AudioContext, t: number) => void) => {
  const c = audio();
  if (c) fn(c, c.currentTime + 0.01);
};

export const sfx = {
  /** A die tumbling in a cup and landing: a rattle of clicks that slows, then a thump. */
  dice: () =>
    play((c, t) => {
      let at = t;
      for (let i = 0; i < 9; i++) {
        click(c, at, 1400 + Math.random() * 1600, 0.35 - i * 0.02);
        at += 0.045 + i * 0.012;
      }
      tone(c, at + 0.02, 140, 0.12, "sine", 0.35, 70);
    }),
  step: () => play((c, t) => tone(c, t, 520 + Math.random() * 60, 0.07, "square", 0.05)),
  climb: () => play((c, t) => [0, 1, 2, 3].forEach((i) => tone(c, t + i * 0.09, 440 * 2 ** (i * 0.25), 0.08, "triangle", 0.12))),
  slide: () => play((c, t) => tone(c, t, 700, 0.6, "sawtooth", 0.1, 90)),
  lock: () => play((c, t) => tone(c, t, 660, 0.08, "triangle", 0.15)),
  clash: () => play((c, t) => [0, 1].forEach((i) => tone(c, t + i * 0.12, 300, 0.1, "square", 0.08))),
  /** A tiny camera: two clicks and a happy chirp. */
  shutter: () =>
    play((c, t) => {
      click(c, t, 2200, 0.35);
      click(c, t + 0.06, 1500, 0.25);
      [1568, 2093].forEach((f, i) => tone(c, t + 0.15 + i * 0.07, f, 0.1, "sine", 0.06));
    }),
  pop: () => play((c, t) => tone(c, t, 880, 0.1, "sine", 0.18, 220)),
  tick: () => play((c, t) => tone(c, t, 1000, 0.04, "square", 0.04)),
  cheer: () => play((c, t) => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(c, t + i * 0.08, f, 0.22, "square", 0.09))),
  fanfare: () =>
    play((c, t) => {
      [523, 659, 784, 1047].forEach((f, i) => tone(c, t + i * 0.1, f, 0.18, "square", 0.1));
      [784, 1047, 1319, 1568].forEach((f, i) => tone(c, t + 0.45 + i * 0.07, f, 0.3, "triangle", 0.12));
    }),
  miss: () => play((c, t) => [392, 330, 262].forEach((f, i) => tone(c, t + i * 0.14, f, 0.2, "triangle", 0.12))),
  sparkle: () => play((c, t) => [1568, 1976, 2349, 2637, 3136].forEach((f, i) => tone(c, t + i * 0.05, f, 0.12, "sine", 0.07))),
  /** One flash of a signal lamp: a soft bell at the lamp's own pitch. */
  lamp: (freq: number) => play((c, t) => { tone(c, t, freq, 0.6, "sine", 0.1); tone(c, t, freq * 2, 0.3, "sine", 0.03); }),
  /** A ship's horn when it docks safely. */
  horn: () => play((c, t) => { tone(c, t, 196, 0.5, "sawtooth", 0.05); tone(c, t, 247, 0.5, "sawtooth", 0.04); }),
  /** The fog bell when a ship is lost. */
  fog: () => play((c, t) => { tone(c, t, 330, 0.7, "sine", 0.08); tone(c, t + 0.35, 330, 0.7, "sine", 0.05); }),
  reveal: () => play((c, t) => tone(c, t, 220, 0.35, "sawtooth", 0.06, 880)),
  coin: () => play((c, t) => [988, 1319].forEach((f, i) => tone(c, t + i * 0.06, f, 0.12, "square", 0.06))),
  hit: () => play((c, t) => { tone(c, t, 160, 0.25, "sawtooth", 0.18, 50); click(c, t, 500, 0.4); }),
  jump: () => play((c, t) => tone(c, t, 300, 0.18, "square", 0.06, 760)),
  whoosh: () => play((c, t) => click(c, t, 900, 0.2)),
  count: () => play((c, t) => tone(c, t, 660, 0.12, "square", 0.1)),
  go: () => play((c, t) => tone(c, t, 1320, 0.35, "square", 0.12)),
  /** Two balls meeting: a hard click whose loudness follows the speed (0..1). */
  clack: (v: number) => play((c, t) => { click(c, t, 2600, 0.15 + 0.5 * Math.min(1, v)); tone(c, t, 900, 0.03, "sine", 0.05 + 0.1 * Math.min(1, v)); }),
  rail: (v: number) => play((c, t) => tone(c, t, 110, 0.08, "sine", 0.06 + 0.2 * Math.min(1, v), 70)),
  pocket: () => play((c, t) => { tone(c, t, 220, 0.2, "sine", 0.2, 90); click(c, t + 0.12, 700, 0.15); }),
  strike: (v: number) => play((c, t) => { click(c, t, 1800, 0.2 + 0.5 * Math.min(1, v)); tone(c, t, 260, 0.06, "sine", 0.1 + 0.15 * Math.min(1, v), 120); }),
};

/** Lower-level pieces for games that schedule their own sound (the rhythm game). */
export const synth = {
  ctx: (): AudioContext | null => audio(),
  tone,
  click,
  setBus: (n: AudioNode | null) => { bus = n; },
};

export function buzz(ms: number | number[]) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported */
  }
}
