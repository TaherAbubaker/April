import { isSongKey, loopDrift, loopPosition, SONG_URL } from "./song";

export interface PartyMusicState {
  song: string | null;
  /** Server time (ms) when the song started. */
  started: number | null;
  playing: boolean;
}

const CHECK_MS = 1000;
const DRIFT_LIMIT = 0.06; // seconds; more than this and the song is nudged back into step

/**
 * Plays the birthday recording. Both of you hear the same moment of it: the position is worked out from the server's
 * clock (corrected for the round trip of each poll), and checked every second.
 */
export class PartyPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private buffer: AudioBuffer | null = null;
  private loading: Promise<void> | null = null;
  private source: AudioBufferSourceNode | null = null;
  private sourceStartCtx = 0; // ctx.currentTime when the source was started
  private sourceStartPos = 0; // song position (s) it was started at
  private timer: ReturnType<typeof setInterval> | null = null;
  private state: PartyMusicState = { song: null, started: null, playing: false };
  private samples: { rtt: number; offset: number }[] = [];
  private offsetSet = false;
  private offset = 0; // server clock minus this device's clock, in ms
  private volume = 0.7;

  /** Call from a click or key press. Returns whether sound is allowed. */
  async unlock(): Promise<boolean> {
    if (typeof window === "undefined") return false;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return false;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
    }
    try {
      await this.ctx.resume();
    } catch {
      /* stays suspended until the next click */
    }
    this.load();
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
  update(state: PartyMusicState, serverNowMs: number, rttMs = 0) {
    // The server stamped "now" about half a round trip ago. Keep the samples with the shortest trips, which are the
    // most accurate, and only move the clock offset when it is clearly off.
    const sample = serverNowMs + rttMs / 2 - Date.now();
    this.samples.push({ rtt: rttMs, offset: sample });
    if (this.samples.length > 12) this.samples.shift();
    const best = [...this.samples].sort((a, b) => a.rtt - b.rtt).slice(0, 3);
    const target = best.reduce((n, s) => n + s.offset, 0) / best.length;
    if (!this.offsetSet || Math.abs(target - this.offset) > 35) {
      this.offset = target;
      this.offsetSet = true;
    }
    const changed = state.song !== this.state.song || state.started !== this.state.started || state.playing !== this.state.playing;
    this.state = state;
    if (changed) {
      this.stopSource();
      this.sync();
    }
  }

  private load() {
    if (this.loading || !this.ctx) return;
    const ctx = this.ctx;
    this.loading = fetch(SONG_URL)
      .then((r) => r.arrayBuffer())
      .then((data) => ctx.decodeAudioData(data))
      .then((buf) => {
        this.buffer = buf;
        this.sync();
      })
      .catch(() => {
        this.loading = null;
      });
  }

  private live(): boolean {
    return this.state.playing && isSongKey(this.state.song) && this.state.started !== null && this.ctx?.state === "running" && this.buffer !== null;
  }

  private sync() {
    if (this.live()) {
      if (!this.timer) this.timer = setInterval(() => this.check(), CHECK_MS);
      this.check();
    } else {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      this.stopSource();
    }
  }

  private wanted(): number {
    return loopPosition(this.state.started!, Date.now() + this.offset, this.buffer!.duration);
  }

  private check() {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.buffer || !this.live()) return;
    const want = this.wanted();
    if (this.source) {
      const have = (this.sourceStartPos + (ctx.currentTime - this.sourceStartCtx)) % this.buffer.duration;
      if (loopDrift(have, want, this.buffer.duration) <= DRIFT_LIMIT) return;
      this.stopSource();
    }
    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    src.loop = true;
    src.connect(this.master);
    src.start(0, want);
    this.source = src;
    this.sourceStartCtx = ctx.currentTime;
    this.sourceStartPos = want;
  }

  private stopSource() {
    try {
      this.source?.stop();
    } catch {
      /* already stopped */
    }
    this.source?.disconnect();
    this.source = null;
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.stopSource();
    void this.ctx?.close();
    this.ctx = null;
    this.master = null;
    this.buffer = null;
    this.loading = null;
  }
}
