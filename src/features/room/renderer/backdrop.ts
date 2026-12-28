/** Wall and floor painters for the full 320x180 room backdrop. Keyed by shared_rooms.wall_key / floor_key. */
import { C, rect, type Ctx } from "./palette";
import { paintBirthdayFloor, paintBirthdayWall } from "./sprites-birthday";
import { paintMuseumFloor, paintMuseumWall } from "./sprites-museum";
import { paintArcadeFloor, paintArcadeWall } from "./sprites-arcade";
import { FLOOR_LINE, ROOM_HEIGHT, ROOM_WIDTH } from "../types";

type Painter = (ctx: Ctx) => void;

const WALLS: Record<string, Painter> = {
  arcade_wall: paintArcadeWall,
  museum_wall: paintMuseumWall,
  birthday_wall: paintBirthdayWall,
  blossom_stripes(ctx) {
    rect(ctx, "#f8dde0", 0, 0, ROOM_WIDTH, FLOOR_LINE);
    for (let x = 0; x < ROOM_WIDTH; x += 16) rect(ctx, "#f4cdd4", x, 0, 8, FLOOR_LINE);
    // tiny blossoms between the stripes
    for (let row = 0; row < 5; row++) {
      for (let x = 12 + (row % 2) * 16; x < ROOM_WIDTH; x += 32) {
        const y = 10 + row * 18;
        rect(ctx, C.cream, x, y, 1, 1);
        rect(ctx, C.cream, x - 1, y + 1, 3, 1);
        rect(ctx, C.cream, x, y + 2, 1, 1);
      }
    }
    // crown moulding, wainscot and baseboard
    rect(ctx, C.linenDeep, 0, 0, ROOM_WIDTH, 3);
    rect(ctx, C.cream, 0, 3, ROOM_WIDTH, 1);
    rect(ctx, C.cream, 0, 98, ROOM_WIDTH, 16);
    for (let x = 0; x < ROOM_WIDTH; x += 40) rect(ctx, C.linen, x + 4, 102, 32, 9);
    rect(ctx, C.linenDeep, 0, 97, ROOM_WIDTH, 2);
    rect(ctx, "#d9b88e", 0, 114, ROOM_WIDTH, 4);
    rect(ctx, "#c4a075", 0, 117, ROOM_WIDTH, 1);
  },
};

const FLOORS: Record<string, Painter> = {
  arcade_floor: paintArcadeFloor,
  museum_floor: paintMuseumFloor,
  birthday_floor: paintBirthdayFloor,
  oak_planks(ctx) {
    const tones = ["#c98b57", "#cf935f", "#c4854f"];
    const rows = Math.ceil((ROOM_HEIGHT - FLOOR_LINE) / 10);
    for (let r = 0; r < rows; r++) {
      const y = FLOOR_LINE + r * 10;
      rect(ctx, tones[r % 3], 0, y, ROOM_WIDTH, 10);
      rect(ctx, "#a8693f", 0, y + 9, ROOM_WIDTH, 1);
      for (let x = (r % 2) * 28; x < ROOM_WIDTH; x += 56) rect(ctx, "#a8693f", x, y, 1, 10);
      rect(ctx, "rgba(255,255,255,0.12)", 0, y, ROOM_WIDTH, 1);
    }
    rect(ctx, "rgba(59,44,48,0.22)", 0, FLOOR_LINE, ROOM_WIDTH, 3);
  },
};

export const DEFAULT_WALL = "blossom_stripes";
export const DEFAULT_FLOOR = "oak_planks";

export function paintBackdrop(ctx: Ctx, wallKey: string, floorKey: string): void {
  (WALLS[wallKey] ?? WALLS[DEFAULT_WALL])(ctx);
  (FLOORS[floorKey] ?? FLOORS[DEFAULT_FLOOR])(ctx);
}
