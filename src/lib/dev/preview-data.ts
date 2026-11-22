/**
 * DEV PREVIEW ONLY — sample data used when APRIL_DEV_PREVIEW=1 and Supabase is not connected.
 * Mirrors the starter room seeded by supabase/migrations/0001_identity_and_rooms.sql.
 * Nothing here is ever reachable in a production build (see isDevPreview in lib/env.ts).
 */
import { parseAvatarConfig, type Person, type RoomState } from "@/features/room/types";

export const PREVIEW_VIEWER: Person & { isOwner: boolean; roomId: string } = {
  id: "preview-viewer",
  displayName: "Taher",
  isOwner: true,
  roomId: "preview-room",
  avatar: parseAvatarConfig({ skin: "#F2C9A0", hairStyle: "short", hair: "#3A2A22", shirt: "#7FB7D9" }),
};

export const PREVIEW_PARTNER: Person = {
  id: "preview-partner",
  displayName: "Dua",
  avatar: parseAvatarConfig({ skin: "#E8B98F", hairStyle: "long", hair: "#5B3A2E", shirt: "#F2A7B8" }),
};

type Seed = [id: string, key: string, name: string, placement: "floor" | "wall", w: number, h: number, interaction: PlacedItemInteraction, x: number, y: number, layer: number];
type PlacedItemInteraction = RoomState["furniture"][number]["interaction"];

const SEEDS: Seed[] = [
  ["f1", "rug_round", "Round rug", "floor", 100, 14, null, 140, 172, -1],
  ["f2", "bookshelf", "Bookshelf", "floor", 30, 56, "scrapbook", 28, 150, 0],
  ["f3", "plant_fern", "Fern", "floor", 16, 26, null, 62, 160, 0],
  ["f4", "window_day", "Window", "wall", 44, 38, "window", 96, 84, 0],
  ["f5", "sofa", "Sofa", "floor", 60, 28, "sit", 118, 160, 0],
  ["f6", "photo_wall", "Photo wall", "wall", 34, 30, "photos", 172, 80, 0],
  ["f7", "floor_lamp", "Floor lamp", "floor", 8, 42, null, 190, 156, 0],
  ["f8", "arcade", "Arcade machine", "floor", 24, 48, "arcade", 214, 152, 0],
  ["f9", "trophy_shelf", "Trophy shelf", "wall", 36, 14, "trophies", 238, 66, 0],
  ["f10", "desk_setup", "Computer desk", "floor", 56, 46, "games", 272, 152, 0],
  ["f11", "calendar", "Wall calendar", "wall", 18, 22, "calendar", 298, 66, 0],
];

export const PREVIEW_ROOM: RoomState = {
  id: "preview-room",
  name: "Our Little World",
  wallKey: "blossom_stripes",
  floorKey: "oak_planks",
  xp: 150,
  furniture: SEEDS.map(([id, key, name, placement, width, height, interaction, x, y, layer]) => ({
    id, key, name, placement, width, height, interaction, x, y, layer, flipped: false,
  })),
};
