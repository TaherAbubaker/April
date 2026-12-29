import { eventsBetween, isSongKey, SONGS, songClock, type SongKey } from "./songs";

export interface PartyMusicState {
  song: string | null;
  /** Server time (ms) when the song started. */
  started: number | null;
  playing: boolean;
}

const LOOKAHEAD = 1.2; // seconds of notes scheduled ahead of the clock
const TICK_MS = 250;

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/**
 * A tiny music-box synthesiser. Both of you play the same song from the same server clock, so you hear it together.
 * Everything is generated here: no audio files.
 */
export class PartyPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private state: PartyMusicState = { song: null, started: null, playing: false };
  private offset = 0; // server clock minus this device's clock, in ms
  private scheduledUntil = 0; // song-time (s) up to which notes are already scheduled
  private volume = 0.6;
  private song: SongKey | null = null;

  /** Call from a click or key press. Returns whether sound is allowed. */
  async unlock(): Promise<boolean> {
    if (typeof window === "undefined") return false;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return false;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp).connect(this.ctx.destination);
    }
    try {
      await this.ctx.resume();
    } catch {
      /* stays suspended until the next click */
    }
    this.sync();
    return this.ctx.state === "running";
  }

  get running(): boolean {
    return this.ctx?.state === "running";
  }

  setVolume(v: number) {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
  }

  /** Feed the latest shared state (and the server clock) from each poll. */
  update(state: PartyMusicState, serverNowMs: number) {
    this.offset = serverNowMs - Date.now();
    const changed = state.song !== this.state.song || state.started !== this.state.started || state.playing !== this.state.playing;
    this.state = state;
    if (changed) {
      this.song = isSongKey(state.song) ? state.song : null;
      this.scheduledUntil = 0;
      this.sync();
    }
  }

  private sync() {
    const live = this.state.playing && this.song !== null && this.state.started !== null && this.ctx?.state === "running";
    if (live && !this.timer) this.timer = setInterval(() => this.tick(), TICK_MS);
    if (!live && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (live) this.tick();
  }

  private tick() {
    const ctx = this.ctx;
    const song = this.song ? SONGS[this.song] : null;
    if (!ctx || !this.master || !song || this.state.started === null || !this.state.playing) return;
    const now = songClock(this.state.started, Date.now() + this.offset);
    const from = Math.max(now, this.scheduledUntil);
    const to = now + LOOKAHEAD;
    if (to <= from) return;
    for (const e of eventsBetween(song, from, to)) {
      const when = ctx.currentTime + (e.at - now);
      for (const n of e.notes) this.note(hz(n), when, e.dur, e.voice);
    }
    this.scheduledUntil = to;
  }

  private note(freq: number, when: number, dur: number, voice: "lead" | "bass") {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.connect(this.master!);
    if (voice === "lead") {
      // music-box: a sine with a bright, quick-fading octave above
      const len = Math.max(0.5, Math.min(dur * 1.4, 1.6));
      out.gain.setValueAtTime(0.0001, when);
      out.gain.exponentialRampToValueAtTime(0.26, when + 0.006);
      out.gain.exponentialRampToValueAtTime(0.0001, when + len);
      this.osc("sine", freq, when, len, out, 1);
      const bell = ctx.createGain();
      bell.gain.setValueAtTime(0.0001, when);
      bell.gain.exponentialRampToValueAtTime(0.5, when + 0.004);
      bell.gain.exponentialRampToValueAtTime(0.0001, when + 0.28);
      bell.connect(out);
      this.osc("sine", freq * 2, when, 0.3, bell, 1);
    } else {
      const len = Math.max(0.35, dur * 0.95);
      out.gain.setValueAtTime(0.0001, when);
      out.gain.exponentialRampToValueAtTime(0.13, when + 0.02);
      out.gain.exponentialRampToValueAtTime(0.0001, when + len);
      this.osc("triangle", freq, when, len, out, 1);
    }
  }

  private osc(type: OscillatorType, freq: number, when: number, len: number, dest: AudioNode, gain: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gain;
    o.connect(g).connect(dest);
    o.start(when);
    o.stop(when + len + 0.05);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    void this.ctx?.close();
    this.ctx = null;
    this.master = null;
  }
}
