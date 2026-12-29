import { z } from "zod";
import type { Seat } from "./world/types";

/** Logical pixel space of the shared room. Everything is stored in these units and scaled up for display. */
export const ROOM_WIDTH = 320;
export const ROOM_HEIGHT = 180;
/** Y where the wall meets the floor. */
export const FLOOR_LINE = 118;
/** Walkable band (avatar feet) on the floor. */
export const WALK_MIN_Y = 130;
export const WALK_MAX_Y = 172;
export const WALK_MIN_X = 12;
export const WALK_MAX_X = 308;

export const ROOM_INTERACTIONS = [
  "games",
  "arcade",
  "scrapbook",
  "photos",
  "trophies",
  "calendar",
  "sit",
  "window",
  "lamp",
  "plant",
  "jukebox",
  "door",
  "uno",
  "scores",
  "frame",
  "cabinet",
  "capsules",
  "bd_door",
  "bd_music",
  "bd_cake",
  "bd_flag",
] as const;
export type RoomInteraction = (typeof ROOM_INTERACTIONS)[number];

export interface PlacedItem {
  id: string;
  key: string;
  name: string;
  placement: "floor" | "wall";
  /** Anchor is bottom-centre, in room pixels. */
  x: number;
  y: number;
  layer: number;
  flipped: boolean;
  width: number;
  height: number;
  interaction: RoomInteraction | null;
  /** Places a person can sit on this item (empty for most furniture). */
  seats: Seat[];
}

export interface CatAccessory {
  key: string;
  name: string;
  minLevel: number;
}

/** Shared, changeable state of the room's living objects. */
export interface RoomLife {
  lampOn: boolean;
  fernWateredAt: string | null;
  fernWaterings: number;
  /** Key of the accessory Lucky is wearing, if any. */
  catAccessory: string | null;
  /** The room's XP, so the level (and what it unlocks) can update while the room is open. */
  xp: number;
}

export type RoomArea = "home" | "arcade" | "museum" | "birthday";

export interface RoomState {
  id: string;
  area: RoomArea;
  name: string;
  wallKey: string;
  floorKey: string;
  xp: number;
  life: RoomLife;
  /** Everything Lucky can wear, with the room level that unlocks it. */
  catAccessories: CatAccessory[];
  furniture: PlacedItem[];
}

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const HAIR_STYLES = ["short", "long", "curly", "curlyLong"] as const;
export const BEARDS = ["none", "stubble", "full"] as const;
export const OUTFITS = ["tee", "stripes", "cardigan", "hoodie", "pajamas", "dressy", "knit"] as const;
export const ACCESSORIES = ["none", "glasses", "flower", "scarf", "beanie", "crown", "shades"] as const;

export const avatarConfigSchema = z.object({
  skin: hex.default("#F2C9A0"),
  hairStyle: z.enum(HAIR_STYLES).default("short"),
  hair: hex.default("#3A2A22"),
  shirt: hex.default("#7FB7D9"),
  beard: z.enum(BEARDS).default("none"),
  mustache: z.boolean().default(false),
  outfit: z.enum(OUTFITS).default("tee"),
  accessory: z.enum(ACCESSORIES).default("none"),
});
export type AvatarConfig = z.infer<typeof avatarConfigSchema>;

/** Parses jsonb from the database; anything malformed falls back to safe defaults. */
export function parseAvatarConfig(raw: unknown): AvatarConfig {
  const parsed = avatarConfigSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : avatarConfigSchema.parse({});
}

export interface Person {
  id: string;
  displayName: string;
  avatar: AvatarConfig;
}

export function isRoomInteraction(v: unknown): v is RoomInteraction {
  return typeof v === "string" && (ROOM_INTERACTIONS as readonly string[]).includes(v);
}

const seatSchema = z.array(z.object({ dx: z.number(), dy: z.number(), face: z.enum(["left", "right"]) }));

/** Parses the catalog's seats jsonb; malformed data means "no seats" rather than a crash. */
export function parseSeats(raw: unknown): Seat[] {
  const parsed = seatSchema.safeParse(raw ?? []);
  return parsed.success ? parsed.data : [];
}
