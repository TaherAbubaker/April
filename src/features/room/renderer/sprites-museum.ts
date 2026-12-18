/** Furniture and backdrop for the Museum: a calm gallery in cream and sage with gold frames. */
import { C, ellipse, rect, type Ctx } from "./palette";
import type { SpriteDef } from "./sprites";
import { FLOOR_LINE, ROOM_HEIGHT, ROOM_WIDTH } from "../types";

const WALL = "#efe6d2";
const WALL_DEEP = "#e3d8bf";
const SAGE = "#8fb09a";
const SAGE_DARK = "#6f9580";
const SAGE_LIGHT = "#a9c8b3";

export function paintMuseumWall(ctx: Ctx): void {
  rect(ctx, WALL, 0, 0, ROOM_WIDTH, FLOOR_LINE);
  // faint vertical panelling
  for (let x = 0; x < ROOM_WIDTH; x += 20) rect(ctx, WALL_DEEP, x, 4, 1, 92);
  // tiny gold stars between the panels
  for (let row = 0; row < 4; row++) {
    for (let x = 10 + (row % 2) * 20; x < ROOM_WIDTH; x += 40) {
      const y = 14 + row * 22;
      rect(ctx, "#e6d3a0", x, y, 1, 1);
      rect(ctx, "#e6d3a0", x - 1, y + 1, 3, 1);
      rect(ctx, "#e6d3a0", x, y + 2, 1, 1);
    }
  }
  rect(ctx, SAGE_DARK, 0, 0, ROOM_WIDTH, 3);
  rect(ctx, C.cream, 0, 3, ROOM_WIDTH, 1);
  // sage wainscot with a rail
  rect(ctx, SAGE, 0, 98, ROOM_WIDTH, 16);
  for (let x = 0; x < ROOM_WIDTH; x += 40) {
    rect(ctx, SAGE_DARK, x + 4, 102, 32, 9);
    rect(ctx, SAGE_LIGHT, x + 4, 102, 32, 1);
  }
  rect(ctx, C.cream, 0, 97, ROOM_WIDTH, 2);
  rect(ctx, "#6a8a76", 0, 114, ROOM_WIDTH, 4);
  rect(ctx, "#557562", 0, 117, ROOM_WIDTH, 1);
}

export function paintMuseumFloor(ctx: Ctx): void {
  const tones = ["#d8c7a6", "#dccdae", "#d2c0a0"];
  const rows = Math.ceil((ROOM_HEIGHT - FLOOR_LINE) / 10);
  for (let r = 0; r < rows; r++) {
    const y = FLOOR_LINE + r * 10;
    rect(ctx, tones[r % 3], 0, y, ROOM_WIDTH, 10);
    rect(ctx, "#bfaa86", 0, y + 9, ROOM_WIDTH, 1);
    // parquet blocks
    for (let x = (r % 2) * 20; x < ROOM_WIDTH; x += 40) rect(ctx, "#bfaa86", x, y, 1, 10);
    rect(ctx, "rgba(255,255,255,0.16)", 0, y, ROOM_WIDTH, 1);
  }
  rect(ctx, "rgba(59,44,48,0.2)", 0, FLOOR_LINE, ROOM_WIDTH, 3);
}

/** Inner picture area of a frame (sprite pixels). The page draws the memory on top of exactly this box. */
export const FRAME_INNER = { x: 4, y: 4, w: 32, h: 26 } as const;
/** Where the six cabinet slots sit inside the cabinet sprite (centres, sprite pixels). */
export const CABINET_SLOTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 16, y: 14 }, { x: 38, y: 14 }, { x: 60, y: 14 },
  { x: 16, y: 31 }, { x: 38, y: 31 }, { x: 60, y: 31 },
];

const museumFrame: SpriteDef = {
  width: 40,
  height: 34,
  paint(ctx) {
    rect(ctx, C.goldDark, 0, 0, 40, 34);
    rect(ctx, C.gold, 1, 1, 38, 32);
    rect(ctx, "#fbe29a", 1, 1, 38, 1);
    rect(ctx, C.goldDark, 3, 3, 34, 28);
    rect(ctx, C.cream, 4, 4, 32, 26);
    // empty frame: a soft little sun-and-hill so it never looks broken
    rect(ctx, "#f6ead2", 5, 5, 30, 24);
    rect(ctx, "#e8d9b8", 5, 22, 30, 7);
    ellipse(ctx, "#f0dca8", 26, 12, 4, 3);
    // hanging nail
    rect(ctx, C.goldDark, 19, 0, 2, 1);
  },
};

const museumCabinet: SpriteDef = {
  width: 76,
  height: 40,
  paint(ctx) {
    rect(ctx, C.woodDark, 0, 0, 76, 40);
    rect(ctx, C.wood, 1, 1, 74, 38);
    rect(ctx, "#3a2d52", 3, 3, 70, 34);          // velvet back
    rect(ctx, "#4a3b66", 3, 3, 70, 34);
    rect(ctx, "#5a4876", 3, 3, 70, 1);
    rect(ctx, C.gold, 3, 0, 70, 1);              // gilt cornice
    for (const y of [20, 37]) {
      rect(ctx, C.woodMid, 3, y, 70, 2);          // shelves
      rect(ctx, C.woodLight, 3, y, 70, 1);
    }
    for (const x of [27, 49]) rect(ctx, "rgba(0,0,0,0.18)", x, 3, 1, 34);
    // a bit of glass shine
    rect(ctx, "rgba(255,255,255,0.1)", 6, 4, 2, 14);
    rect(ctx, "rgba(255,255,255,0.1)", 10, 4, 1, 14);
    // empty slots: little felt rings
    for (const s of CABINET_SLOTS) ellipse(ctx, "rgba(255,255,255,0.08)", s.x, s.y + 4, 6, 2);
    rect(ctx, C.woodDark, 0, 39, 76, 1);
  },
};

/** Slot centres on the capsule shelf (sprite pixels); a capsule is drawn about 11 x 14 around each. */
export const SHELF_SLOTS: ReadonlyArray<number> = [9, 22, 35, 48, 61];

const museumShelf: SpriteDef = {
  width: 70,
  height: 20,
  paint(ctx) {
    rect(ctx, C.woodDark, 0, 17, 70, 3);
    rect(ctx, C.wood, 0, 16, 70, 2);
    rect(ctx, C.woodLight, 0, 16, 70, 1);
    // brackets
    for (const x of [4, 62]) { rect(ctx, C.woodDark, x, 18, 3, 2); }
    // little glow rings where capsules rest
    for (const x of SHELF_SLOTS) ellipse(ctx, "rgba(0,0,0,0.12)", x, 16, 5, 1);
  },
};

const museumBench: SpriteDef = {
  width: 64,
  height: 18,
  paint(ctx) {
    rect(ctx, C.woodDark, 4, 12, 4, 6);
    rect(ctx, C.woodDark, 56, 12, 4, 6);
    rect(ctx, SAGE_DARK, 0, 3, 64, 10);
    rect(ctx, SAGE, 1, 3, 62, 8);
    rect(ctx, SAGE_LIGHT, 1, 3, 62, 1);
    rect(ctx, "#557562", 0, 11, 64, 2);
    // two buttons on the cushion
    for (const x of [18, 46]) rect(ctx, SAGE_DARK, x, 6, 2, 2);
  },
};

const museumRug: SpriteDef = {
  width: 150,
  height: 14,
  paint(ctx) {
    ellipse(ctx, SAGE_DARK, 75, 7, 75, 7);
    ellipse(ctx, C.cream, 75, 7, 71, 6);
    ellipse(ctx, SAGE_LIGHT, 75, 7, 66, 5);
    ellipse(ctx, "#c6dccd", 75, 7, 60, 4);
    for (let i = -48; i <= 48; i += 12) rect(ctx, C.gold, 75 + i, 6, 2, 2);
  },
};

/** Lucky, asleep on a round cushion. Static on purpose: the Museum is quiet. */
const museumCushion: SpriteDef = {
  width: 30,
  height: 14,
  paint(ctx) {
    ellipse(ctx, "#b9566f", 15, 9, 15, 5);
    ellipse(ctx, C.blossom, 15, 8, 14, 4);
    // curled cat
    ellipse(ctx, "#e8e1d6", 15, 6, 10, 5);
    ellipse(ctx, "#f4efe6", 14, 5, 8, 3);
    rect(ctx, "#cbbfae", 8, 4, 2, 4);
    rect(ctx, "#cbbfae", 13, 3, 2, 3);
    // head with closed eyes and ears
    ellipse(ctx, "#f4efe6", 22, 6, 4, 3);
    rect(ctx, "#e8e1d6", 19, 2, 2, 2);
    rect(ctx, "#e8e1d6", 24, 2, 2, 2);
    rect(ctx, C.ink, 21, 6, 2, 1);
    rect(ctx, C.ink, 24, 6, 1, 1);
    rect(ctx, C.rose, 23, 7, 1, 1);
    // tail wrapped round the front
    rect(ctx, "#e8e1d6", 6, 9, 14, 2);
    rect(ctx, "#cbbfae", 6, 10, 6, 1);
  },
};

const museumDoor: SpriteDef = {
  width: 30,
  height: 48,
  paint(ctx) {
    rect(ctx, C.woodDark, 0, 0, 30, 48);
    rect(ctx, C.wood, 2, 2, 26, 46);
    rect(ctx, SAGE, 4, 4, 22, 44);
    rect(ctx, SAGE_LIGHT, 4, 4, 22, 1);
    rect(ctx, SAGE_DARK, 7, 8, 16, 14);
    rect(ctx, SAGE, 8, 9, 14, 12);
    rect(ctx, SAGE_DARK, 7, 26, 16, 16);
    rect(ctx, SAGE, 8, 27, 14, 14);
    // a little frame on the door
    rect(ctx, C.gold, 12, 11, 6, 8);
    rect(ctx, C.cream, 13, 12, 4, 6);
    rect(ctx, C.blossom, 14, 14, 2, 2);
    rect(ctx, C.goldDark, 21, 28, 3, 3);
    rect(ctx, C.gold, 21, 28, 2, 2);
    rect(ctx, "#557562", 2, 46, 26, 2);
  },
};

export const MUSEUM_SPRITES: Record<string, SpriteDef> = {
  museum_frame: museumFrame,
  museum_cabinet: museumCabinet,
  museum_shelf: museumShelf,
  museum_bench: museumBench,
  museum_rug: museumRug,
  museum_cushion: museumCushion,
  museum_door: museumDoor,
};
