/**
 * WorldClient — this device's view of the ONE shared room.
 *
 * It holds no game rules and runs no simulation. It mirrors the authoritative `room_actors` rows,
 * asks the database to perform actions (move, sit, wave…) and renders whatever comes back, the same
 * on every device. Plain TypeScript: no React, no Phaser, so it is tested in Node.
 *
 * Resilience:
 *  - Changes arrive over Realtime and are ordered by `seq`, so late or duplicate events are harmless.
 *  - If Realtime is down the client polls; when it recovers (or the tab wakes) it re-fetches everything.
 *  - Clock skew between devices is corrected with a server-time offset.
 */
import type { RoomArea } from "../types.ts";
import { distance, isWalking, positionAt } from "./motion.ts";
import {
  parseActor,
  toActionError,
  type Actor,
  type ActorRow,
  type ConnectionStatus,
  type Seat,
  type WorldRpc,
  type WorldView,
} from "./types.ts";

export interface TransportHandlers {
  onChange(row: ActorRow, type: "INSERT" | "UPDATE" | "DELETE"): void;
  onStatus(status: "live" | "down"): void;
  /** Ids of the users currently connected to the room. */
  onPresence(userIds: string[]): void;
}

export interface WorldTransport {
  fetchActors(): Promise<ActorRow[]>;
  /** Server time in epoch ms. */
  serverNow(): Promise<number>;
  rpc(name: WorldRpc, args?: Record<string, unknown>): Promise<unknown>;
  subscribe(handlers: TransportHandlers): () => void;
}

export interface WorldClientOptions {
  selfUserId: string;
  /** Which room this view shows. People in the other room are hidden, and Lucky only lives at home. */
  area?: RoomArea;
  /** Local clock; injectable for tests. */
  clock?: () => number;
  /** Poll interval while Realtime is not live. */
  pollMs?: number;
  /** Safety re-sync interval while live. */
  resyncMs?: number;
  /** Random delay before this device asks the cat to move on, so two devices rarely collide. */
  catJitterMs?: number;
  /** Disable background timers (tests drive everything by hand). */
  timers?: boolean;
}

export interface WorldSnapshot {
  status: ConnectionStatus;
  online: ReadonlySet<string>;
  version: number;
}

const CAT_MIN_GAP_MS = 4000;

export class WorldClient implements WorldView {
  private readonly byId = new Map<string, Actor>();
  private list: Actor[] = [];
  private all: Actor[] = [];
  private area: RoomArea;
  private offset = 0;
  private status: ConnectionStatus = "connecting";
  private online: ReadonlySet<string> = new Set();
  private snapshotCache: WorldSnapshot = { status: "connecting", online: this.online, version: 0 };
  private version = 0;
  private readonly listeners = new Set<() => void>();
  private unsubscribe: (() => void) | null = null;
  private timers: Array<ReturnType<typeof setTimeout> | ReturnType<typeof setInterval>> = [];
  private catTimer: ReturnType<typeof setTimeout> | null = null;
  private arrivalTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = true;
  private readonly clock: () => number;
  private readonly opts: Required<Omit<WorldClientOptions, "clock" | "area">>;

  private readonly transport: WorldTransport;

  constructor(transport: WorldTransport, options: WorldClientOptions) {
    this.transport = transport;
    this.clock = options.clock ?? Date.now;
    this.area = options.area ?? "home";
    this.opts = {
      selfUserId: options.selfUserId,
      pollMs: options.pollMs ?? 1500,
      resyncMs: options.resyncMs ?? 30000,
      catJitterMs: options.catJitterMs ?? 1500,
      timers: options.timers ?? true,
    };
  }

  // ------------------------------------------------------------------ WorldView

  actors(): readonly Actor[] {
    return this.list;
  }

  now(): number {
    return this.clock() + this.offset;
  }

  // ------------------------------------------------------------ external store

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): WorldSnapshot => this.snapshotCache;

  private emit(): void {
    this.version += 1;
    this.snapshotCache = { status: this.status, online: this.online, version: this.version };
    for (const l of this.listeners) l();
  }

  // ------------------------------------------------------------------ lifecycle

  async start(): Promise<void> {
    if (!this.stopped) return;
    this.stopped = false;

    this.unsubscribe = this.transport.subscribe({
      onChange: (row, type) => this.applyChange(row, type),
      onStatus: (s) => this.handleStatus(s),
      onPresence: (ids) => {
        this.online = new Set(ids);
        this.emit();
      },
    });

    await Promise.all([this.syncClock(), this.resync()]);

    if (this.opts.timers) {
      this.timers.push(setInterval(() => void this.tick(), this.opts.pollMs));
      this.timers.push(setInterval(() => void this.syncClock(), 60_000));
      if (typeof document !== "undefined") document.addEventListener("visibilitychange", this.onVisibility);
      if (typeof window !== "undefined") window.addEventListener("online", this.onOnline);
    }
    this.scheduleCat();
  }

  stop(): void {
    this.stopped = true;
    this.unsubscribe?.();
    this.unsubscribe = null;
    for (const t of this.timers) {
      clearInterval(t as ReturnType<typeof setInterval>);
      clearTimeout(t as ReturnType<typeof setTimeout>);
    }
    this.timers = [];
    if (this.catTimer) clearTimeout(this.catTimer);
    if (this.arrivalTimer) clearTimeout(this.arrivalTimer);
    this.catTimer = this.arrivalTimer = null;
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", this.onVisibility);
    if (typeof window !== "undefined") window.removeEventListener("online", this.onOnline);
  }

  private readonly onVisibility = () => {
    if (typeof document !== "undefined" && document.visibilityState === "visible") {
      void this.syncClock();
      void this.resync();
      this.scheduleCat();
    }
  };

  private readonly onOnline = () => {
    void this.syncClock();
    void this.resync();
  };

  private lastResync = 0;

  /** Polls while Realtime is down; occasionally re-syncs while it is up as a safety net. */
  private async tick(): Promise<void> {
    if (this.stopped) return;
    const sinceLast = this.clock() - this.lastResync;
    if (this.status !== "live" || sinceLast >= this.opts.resyncMs) await this.resync();
  }

  private handleStatus(s: "live" | "down"): void {
    const next: ConnectionStatus = s === "live" ? "live" : "reconnecting";
    const recovered = next === "live" && this.status !== "live";
    if (next === this.status) return;
    this.status = next;
    this.emit();
    // Anything that happened while we were disconnected is recovered by a full fetch.
    if (recovered) void this.resync();
  }

  // ------------------------------------------------------------------ state sync

  async syncClock(): Promise<void> {
    try {
      const t0 = this.clock();
      const serverMs = await this.transport.serverNow();
      const t1 = this.clock();
      // Assume the reply was generated halfway through the round trip.
      this.offset = serverMs - (t0 + t1) / 2;
    } catch {
      /* keep the previous offset */
    }
  }

  async resync(): Promise<void> {
    try {
      const rows = await this.transport.fetchActors();
      this.lastResync = this.clock();
      const seen = new Set<string>();
      for (const row of rows) {
        seen.add(row.id);
        this.merge(parseActor(row));
      }
      for (const id of [...this.byId.keys()]) if (!seen.has(id)) this.byId.delete(id);
      this.rebuild();
      // A successful fetch proves the network works; if Realtime is silent we stay in "reconnecting".
      this.emit();
      this.scheduleCat();
    } catch {
      if (this.status === "live") {
        this.status = "reconnecting";
        this.emit();
      }
    }
  }

  applyChange(row: ActorRow, type: "INSERT" | "UPDATE" | "DELETE"): void {
    if (type === "DELETE") {
      this.byId.delete(row.id);
    } else {
      this.merge(parseActor(row));
    }
    this.rebuild();
    this.emit();
    this.scheduleCat();
  }

  /** Last write wins by `seq`, so out-of-order or duplicate deliveries never move the world backwards. */
  private merge(next: Actor): void {
    const current = this.byId.get(next.id);
    if (current && current.seq > next.seq) return;
    this.byId.set(next.id, next);
  }

  private rebuild(): void {
    this.all = [...this.byId.values()].sort((a, b) => a.id.localeCompare(b.id));
    this.list = this.all.filter((a) => (a.kind === "cat" ? this.area === "home" : a.area === this.area));
  }

  // ------------------------------------------------------------------ queries

  me(): Actor | undefined {
    return this.all.find((a) => a.userId === this.opts.selfUserId);
  }

  cat(): Actor | undefined {
    return this.list.find((a) => a.kind === "cat");
  }

  /** Seat ids that are currently occupied by a person. */
  occupiedSeats(): Set<string> {
    const taken = new Set<string>();
    for (const a of this.all) if (a.kind === "person" && a.seatId) taken.add(a.seatId);
    return taken;
  }

  /**
   * The free seat on a piece of furniture nearest to where I am (null if none).
   * Purely a convenience: the database re-checks, so a race just produces a "seat_taken" error.
   */
  pickSeat(furnitureId: string, furnitureX: number, seats: readonly Seat[]): string | null {
    const taken = this.occupiedSeats();
    const mine = this.me();
    const here = mine ? positionAt(mine, this.now()) : { x: furnitureX, y: 0 };
    let best: { id: string; d: number } | null = null;
    seats.forEach((seat, i) => {
      const id = `${furnitureId}:${i}`;
      if (taken.has(id) && mine?.seatId !== id) return;
      const d = Math.abs(furnitureX + seat.dx - here.x);
      if (!best || d < best.d) best = { id, d };
    });
    return (best as { id: string } | null)?.id ?? null;
  }

  // ------------------------------------------------------------------ actions

  private async call(name: WorldRpc, args?: Record<string, unknown>): Promise<void> {
    try {
      await this.transport.rpc(name, args);
    } catch (error) {
      throw toActionError(error);
    }
    // Don't wait for Realtime to show the result of my own action.
    await this.resync();
  }

  /** Walk through a door: the database puts me in that room (and leaves me alone if I'm already there). */
  async enter(area: RoomArea, pass?: string): Promise<void> {
    // The Birthday Room only opens with a live pass from the password check.
    if (area === "birthday") {
      if (!pass) throw toActionError(new Error("birthday_locked"));
      await this.call("birthday_enter", { p_token: pass });
      return;
    }
    await this.call("world_enter", { p_area: area });
  }

  /** True once I'm standing in the room this view shows. */
  inThisRoom(): boolean {
    return this.me()?.area === this.area;
  }

  move(x: number, y: number): Promise<void> {
    this.cancelArrival();
    return this.call("world_move", { p_x: x, p_y: y });
  }

  sit(seatId: string): Promise<void> {
    this.cancelArrival();
    return this.call("world_sit", { p_seat: seatId });
  }

  stand(): Promise<void> {
    this.cancelArrival();
    return this.call("world_stand");
  }

  emote(emote: "wave" | "dance"): Promise<void> {
    return this.call("world_emote", { p_emote: emote });
  }

  /** Show a speech-bubble reaction above my head for a few seconds. */
  bubble(emote: string): Promise<void> {
    return this.call("world_bubble", { p_emote: emote });
  }

  petCat(): Promise<void> {
    return this.call("world_pet_cat");
  }

  playWithCat(): Promise<void> {
    return this.call("world_cat_play");
  }

  /** Walk somewhere, then run `then` the moment I arrive (unless something else interrupts me). */
  async moveThen(x: number, y: number, then: () => void): Promise<void> {
    await this.move(x, y);
    const me = this.me();
    if (!me) return;
    const startedAt = me.walkStartedAt;
    const wait = Math.max(0, me.walkStartedAt + me.walkMs - this.now()) + 60;
    this.arrivalTimer = setTimeout(() => {
      this.arrivalTimer = null;
      const latest = this.me();
      if (!this.stopped && latest && latest.walkStartedAt === startedAt) then();
    }, wait);
  }

  private cancelArrival(): void {
    if (this.arrivalTimer) clearTimeout(this.arrivalTimer);
    this.arrivalTimer = null;
  }

  // ------------------------------------------------------------------ the cat

  /**
   * Every open device offers to move the cat along once its current behaviour has ended. The
   * database decides whether that is actually due and what happens next, so duplicates are harmless.
   */
  private scheduleCat(): void {
    if (!this.opts.timers || this.stopped) return;
    if (this.catTimer) clearTimeout(this.catTimer);
    this.catTimer = null;
    const cat = this.cat();
    if (!cat || this.area !== "home") return;
    const now = this.now();
    const due = Math.max(cat.activityUntil ?? 0, cat.updatedAt + CAT_MIN_GAP_MS);
    const delay = Math.max(0, due - now) + Math.random() * this.opts.catJitterMs;
    this.catTimer = setTimeout(() => void this.stepCat(), delay);
  }

  private async stepCat(): Promise<void> {
    this.catTimer = null;
    if (this.stopped) return;
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return; // resumes on visibility
    try {
      await this.transport.rpc("world_cat_step");
    } catch {
      /* not due, offline, or someone else got there first */
    }
    await this.resync(); // also reschedules
    if (!this.catTimer) this.catTimer = setTimeout(() => void this.stepCat(), 3000 + Math.random() * 1000);
  }

  // ------------------------------------------------------------------ helpers for the UI

  /** Where an actor stands right now (server time). */
  positionOf(a: Actor): { x: number; y: number } {
    return positionAt(a, this.now());
  }

  /** The point beside the cat that I should walk to before petting it. */
  approachPointForCat(cat: Actor): { x: number; y: number } {
    const catPos = positionAt(cat, this.now());
    const me = this.me();
    const mine = me ? positionAt(me, this.now()) : catPos;
    const side = mine.x < catPos.x ? -1 : 1;
    return { x: catPos.x + side * 16, y: catPos.y + 2 };
  }

  isMeWalking(): boolean {
    const me = this.me();
    return !!me && isWalking(me, this.now());
  }

  distanceBetween(a: Actor, b: Actor): number {
    const pa = positionAt(a, this.now());
    const pb = positionAt(b, this.now());
    return distance(pa.x, pa.y, pb.x, pb.y);
  }
}
