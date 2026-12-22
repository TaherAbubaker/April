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

let rollGain: GainNode | null = null;
let rollSrc: AudioBufferSourceNode | null = null;
function setRoll(level: number) {
  const c = audio();
  if (!c) return;
  if (!rollSrc) {
    const long = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = long.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { last = last * 0.96 + (Math.random() * 2 - 1) * 0.04; d[i] = last * 6; } // brown-ish noise
    const src = c.createBufferSource();
    src.buffer = long;
    src.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 380;
    rollGain = c.createGain();
    rollGain.gain.value = 0;
    src.connect(lp).connect(rollGain).connect(c.destination);
    src.start();
    rollSrc = src;
  }
  rollGain?.gain.setTargetAtTime(Math.max(0, Math.min(1, level)) * 0.14, c.currentTime, 0.06);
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
  /** Two balls meeting: a hard glassy click whose loudness and brightness follow the speed (0..1). */
  clack: (v: number) =>
    play((c, t) => {
      const k = Math.min(1, v);
      const pitch = 1 + (Math.random() - 0.5) * 0.12;
      click(c, t, 3300 * pitch, 0.14 + 0.5 * k);
      tone(c, t, 2350 * pitch, 0.05, "triangle", 0.04 + 0.12 * k);
      tone(c, t, 4300 * pitch, 0.03, "sine", 0.02 + 0.07 * k);
      tone(c, t, 1150 * pitch, 0.09, "sine", 0.02 + 0.05 * k);
    }),
  /** A ball on the cushion: a dull rubber thud with a little low body. */
  rail: (v: number) =>
    play((c, t) => {
      const k = Math.min(1, v);
      click(c, t, 320, 0.12 + 0.45 * k);
      tone(c, t, 105, 0.14, "sine", 0.06 + 0.22 * k, 55);
      tone(c, t + 0.015, 190, 0.05, "triangle", 0.02 + 0.05 * k);
    }),
  /** A ball dropping: it rattles through the jaws, runs down the chute and knocks into the others. */
  pocket: () =>
    play((c, t) => {
      click(c, t, 2100, 0.16);
      click(c, t + 0.05, 1600, 0.12);
      tone(c, t + 0.04, 300, 0.32, "sine", 0.1, 95);
      click(c, t + 0.15, 1100, 0.1);
      click(c, t + 0.22, 800, 0.1);
      tone(c, t + 0.3, 140, 0.16, "sine", 0.2, 70);
    }),
  /** The cue tip meeting the white ball: a short, woody "tock" that is harder for a harder shot. */
  strike: (v: number) =>
    play((c, t) => {
      const k = Math.min(1, v);
      click(c, t, 1500, 0.22 + 0.5 * k);
      tone(c, t, 430, 0.06, "triangle", 0.1 + 0.22 * k, 230);
      tone(c, t, 2100, 0.02, "sine", 0.03 + 0.06 * k);
    }),
  /** Rolling over a "?" orb: a bright little rising chime. */
  orb: () =>
    play((c, t) => {
      [660, 880, 1320].forEach((f, i) => tone(c, t + i * 0.07, f, 0.22, "triangle", 0.14));
    }),
  /** A power-up is switched on. */
  power: () => play((c, t) => { tone(c, t, 300, 0.25, "sawtooth", 0.08, 900); tone(c, t + 0.1, 900, 0.18, "sine", 0.12); }),
  /** The bomb ball going off. */
  boom: () =>
    play((c, t) => {
      click(c, t, 300, 0.6);
      click(c, t, 120, 0.5);
      tone(c, t, 140, 0.55, "sine", 0.45, 38);
      click(c, t + 0.08, 700, 0.2);
    }),
  /** A hammer tap on ice. */
  iceTap: () => play((c, t) => { click(c, t, 1800, 0.5); tone(c, t, 520, 0.08, "triangle", 0.12, 260); }),
  /** Ice cracking: a few sharp little ticks. */
  iceCrack: () => play((c, t) => { [0, 0.05, 0.11, 0.2].forEach((d, i) => click(c, t + d, 2600 - i * 350, 0.45)); tone(c, t, 1400, 0.18, "square", 0.04, 700); }),
  /** A block breaking free and tumbling. */
  iceCrunch: () => play((c, t) => { click(c, t, 900, 0.7); click(c, t + 0.04, 2200, 0.5); tone(c, t, 220, 0.2, "sawtooth", 0.1, 70); [0.18, 0.3].forEach((d) => click(c, t + d, 1400, 0.3)); }),
  /** A low rumble when the ice shifts. */
  iceRumble: () => play((c, t) => { tone(c, t, 70, 0.7, "sine", 0.3, 40); click(c, t, 160, 0.35); click(c, t + 0.25, 200, 0.25); }),
  /** A plop and bubbles. */
  splash: () => play((c, t) => { click(c, t, 700, 0.7); tone(c, t, 500, 0.25, "sine", 0.2, 140); [0.2, 0.32, 0.42].forEach((d, i) => tone(c, t + d, 400 + i * 160, 0.08, "sine", 0.08, 800 + i * 200)); }),
  /** A little penguin squeak. */
  squeak: () => play((c, t) => { tone(c, t, 900, 0.09, "square", 0.05, 1500); tone(c, t + 0.1, 1100, 0.09, "square", 0.04, 1700); }),
  /** The soft rumble of balls rolling on cloth. Set its level (0..1) every frame while they move, 0 to let it fade. */
  roll: (level: number) => setRoll(level),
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
