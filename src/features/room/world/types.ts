import type { RoomArea } from "../types.ts";
/**
 * Shared-world data model on the client. Mirrors the `room_actors` table
 * (supabase/migrations/0003_shared_world.sql). Kept free of framework imports so it can be tested
 * in plain Node.
 */

export type ActorKind = "person" | "cat";

export type PersonActivity = "idle" | "sit" | "wave" | "dance";
export type CatActivity = "idle" | "sit" | "sleep" | "loaf" | "stretch" | "play" | "purr" | "groom";
/** What an actor is visibly doing right now. "walk" is derived from motion, never stored. */
export type VisibleActivity = PersonActivity | CatActivity | "walk";

/** A row exactly as the database / Realtime delivers it. */
export interface ActorRow {
  id: string;
  room_id: string;
  kind: ActorKind;
  user_id: string | null;
  name: string;
  x: number;
  y: number;
  from_x: number;
  from_y: number;
  walk_started_at: string;
  walk_ms: number;
  face_left: boolean;
  activity: string;
  activity_until: string | null;
  seat_id: string | null;
  area?: string;
  bubble?: string | null;
  bubble_until?: string | null;
  seq: number | string;
  updated_at: string;
}

/** Client model: timestamps are epoch milliseconds on the SERVER's clock. */
export interface Actor {
  id: string;
  roomId: string;
  kind: ActorKind;
  userId: string | null;
  name: string;
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  walkStartedAt: number;
  walkMs: number;
  faceLeft: boolean;
  activity: string;
  activityUntil: number | null;
  seatId: string | null;
  area: RoomArea;
  /** An emote bubble shown above the head until `bubbleUntil` (server clock). */
  bubble?: string | null;
  bubbleUntil?: number | null;
  seq: number;
  updatedAt: number;
}

const toMs = (iso: string): number => {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
};

export function parseActor(row: ActorRow): Actor {
  return {
    id: row.id,
    roomId: row.room_id,
    kind: row.kind,
    userId: row.user_id,
    name: row.name,
    x: Number(row.x),
    y: Number(row.y),
    fromX: Number(row.from_x),
    fromY: Number(row.from_y),
    walkStartedAt: toMs(row.walk_started_at),
    walkMs: Number(row.walk_ms),
    faceLeft: Boolean(row.face_left),
    activity: row.activity,
    activityUntil: row.activity_until ? toMs(row.activity_until) : null,
    seatId: row.seat_id,
    area: row.area === "arcade" || row.area === "museum" || row.area === "birthday" ? row.area : "home",
    bubble: row.bubble ?? null,
    bubbleUntil: row.bubble_until ? toMs(row.bubble_until) : null,
    seq: Number(row.seq),
    updatedAt: toMs(row.updated_at),
  };
}

export interface Seat {
  dx: number;
  dy: number;
  face: "left" | "right";
}

export type WorldRpc =
  | "world_move"
  | "world_sit"
  | "world_stand"
  | "world_emote"
  | "world_bubble"
  | "world_pet_cat"
  | "world_cat_play"
  | "world_cat_step"
  | "world_now"
  | "world_enter"
  | "birthday_enter";

export type ConnectionStatus = "connecting" | "live" | "reconnecting";

/** Failures the UI can explain to a person. The code comes from the database function. */
export const ACTION_ERRORS = ["seat_taken", "stand_first", "too_far", "no_such_seat", "unknown_emote", "bad_coordinates", "no_actor", "unknown_area"] as const;
export type ActionErrorCode = (typeof ACTION_ERRORS)[number] | "network";

export class WorldActionError extends Error {
  readonly code: ActionErrorCode;
  constructor(code: ActionErrorCode, message?: string) {
    super(message ?? code);
    this.name = "WorldActionError";
    this.code = code;
  }
}

export function toActionError(error: unknown): WorldActionError {
  const message = error instanceof Error ? error.message : typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : String(error);
  const code = ACTION_ERRORS.find((c) => message.includes(c));
  return new WorldActionError(code ?? "network", message);
}

/** What the Phaser scene (or anything else that draws the world) needs. */
export interface WorldView {
  actors(): readonly Actor[];
  /** Current time on the server's clock, in ms. */
  now(): number;
}
