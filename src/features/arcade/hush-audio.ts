/** Hush: how the garden sounds. Used by the game and by the sound lab, so what you tune there is what you hear in the game. */

import { beatEvery, humLevel } from "./hush.ts";
import { synth } from "./sfx.ts";

export interface EarParams {
  /** walking distance to your partner in tiles, or -1 when unknown */
  dist: number;
  /** is there a wall or bush between you? */
  wall: boolean;
  rain: boolean;
  wind: boolean;
  /** seconds, for the gusts */
  time: number;
}

export interface Ear {
  update(p: EarParams): void;
  /** Call this every frame; it plays the heartbeat when it is time. */
  beat(nowMs: number, dist: number): boolean;
  /** Your partner's call, as you hear it. pan: -1 left .. 1 right. up: -1 down .. 1 up. */
  call(pan: number, up: number): void;
  setHum(on: boolean): void;
  stop(): void;
}

export function openEar(): Ear | null {
  const c = synth.ctx();
  if (!c) return null;
  const master = c.createGain();
  master.gain.value = 1;
  master.connect(c.destination);

  // the hum: two soft tones, slowly breathing, through a filter that closes behind walls
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 3000;
  const humGain = c.createGain();
  humGain.gain.value = 0;
  const o1 = c.createOscillator();
  const o2 = c.createOscillator();
  o1.type = "sine";
  o2.type = "triangle";
  o1.frequency.value = 174.6;
  o2.frequency.value = 261.6;
  const mix2 = c.createGain();
  mix2.gain.value = 0.4;
  const lfo = c.createOscillator();
  const lfoGain = c.createGain();
  lfo.frequency.value = 0.35;
  lfoGain.gain.value = 3;
  lfo.connect(lfoGain).connect(o1.frequency);
  o1.connect(filter);
  o2.connect(mix2).connect(filter);
  filter.connect(humGain).connect(master);
  [o1, o2, lfo].forEach((o) => o.start());

  // rain: a bed of filtered noise
  const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = c.createBufferSource();
  noise.buffer = buf;
  noise.loop = true;
  const band = c.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 2400;
  const rainGain = c.createGain();
  rainGain.gain.value = 0;
  noise.connect(band).connect(rainGain).connect(master);
  noise.start();

  let humOn = true;
  let lastBeat = 0;
  let stopped = false;

  return {
    update(p) {
      const t = c.currentTime;
      let level = humLevel(p.dist) * 0.16;
      if (p.rain) level *= 0.45;
      if (p.wind) level *= 0.55 + 0.45 * Math.sin(p.time * 0.8);
      if (p.wind && level < 0) level = 0;
      const cutoff = p.wall ? 380 + 900 * humLevel(p.dist) : 3200;
      humGain.gain.setTargetAtTime(humOn ? Math.max(0, level) : 0, t, 0.12);
      filter.frequency.setTargetAtTime(cutoff, t, 0.12);
      rainGain.gain.setTargetAtTime(p.rain ? 0.05 : 0, t, 0.4);
    },
    beat(nowMs, dist) {
      if (stopped || nowMs - lastBeat < beatEvery(dist) * 1000) return false;
      lastBeat = nowMs;
      const t = c.currentTime;
      const vol = 0.05 + 0.12 * humLevel(dist < 0 ? 40 : dist);
      synth.tone(c, t, 62, 0.14, "sine", vol, 40);
      synth.tone(c, t + 0.17, 54, 0.16, "sine", vol * 0.8, 36);
      return true;
    },
    call(pan, up) {
      if (stopped) return;
      const t = c.currentTime;
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      p.connect(master);
      const base = 440 * Math.pow(2, up * 0.4);
      for (const [d, f] of [[0, 1], [0.22, 0.78]] as const) {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = "sine";
        o.frequency.value = base * f;
        g.gain.setValueAtTime(0, t + d);
        g.gain.linearRampToValueAtTime(0.16, t + d + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.5);
        o.connect(g).connect(p);
        o.start(t + d);
        o.stop(t + d + 0.55);
      }
    },
    setHum(on) {
      humOn = on;
    },
    stop() {
      stopped = true;
      const t = c.currentTime;
      humGain.gain.setTargetAtTime(0, t, 0.05);
      rainGain.gain.setTargetAtTime(0, t, 0.05);
      window.setTimeout(() => {
        try { [o1, o2, lfo].forEach((o) => o.stop()); noise.stop(); } catch { /* already stopped */ }
        master.disconnect();
      }, 300);
    },
  };
}
