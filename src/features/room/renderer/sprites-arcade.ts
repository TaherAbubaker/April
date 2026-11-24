/** Furniture and backdrop for the Arcade room. Same pastel pixel style as Home, with a plum-and-neon accent. */
import { C, ellipse, rect, type Ctx } from "./palette";
import type { SpriteDef } from "./sprites";
import { FLOOR_LINE, ROOM_HEIGHT, ROOM_WIDTH } from "../types";

const LAV = "#e6dcf2";
const LAV_DEEP = "#d3c5e6";
const COUCH = "#8f78b8";
const COUCH_DARK = "#6f5a99";
const COUCH_LIGHT = "#ad98d2";
const FELT = "#5f9f86";
const FELT_LIGHT = "#79b99f";

export function paintArcadeWall(ctx: Ctx): void {
  rect(ctx, LAV, 0, 0, ROOM_WIDTH, FLOOR_LINE);
  // soft diamond wallpaper
  for (let row = 0; row < 6; row++) {
    for (let x = 6 + (row % 2) * 12; x < ROOM_WIDTH; x += 24) {
      const y = 10 + row * 16;
      rect(ctx, LAV_DEEP, x, y, 1, 1);
      rect(ctx, LAV_DEEP, x - 1, y + 1, 3, 1);
      rect(ctx, LAV_DEEP, x, y + 2, 1, 1);
    }
  }
  rect(ctx, C.plumLight, 0, 0, ROOM_WIDTH, 3);
  rect(ctx, C.cream, 0, 3, ROOM_WIDTH, 1);
  // plum wainscot with cream panels and a rail
  rect(ctx, C.plumLight, 0, 98, ROOM_WIDTH, 16);
  for (let x = 0; x < ROOM_WIDTH; x += 40) {
    rect(ctx, "#6a5788", x + 4, 102, 32, 9);
    rect(ctx, "#7a679a", x + 4, 102, 32, 1);
  }
  rect(ctx, C.cream, 0, 97, ROOM_WIDTH, 2);
  rect(ctx, C.plum, 0, 114, ROOM_WIDTH, 4);
  rect(ctx, C.plumDeep, 0, 117, ROOM_WIDTH, 1);
}

export function paintArcadeFloor(ctx: Ctx): void {
  const tones = ["#c79ab0", "#cfa3b8", "#c093aa"];
  const rows = Math.ceil((ROOM_HEIGHT - FLOOR_LINE) / 10);
  for (let r = 0; r < rows; r++) {
    const y = FLOOR_LINE + r * 10;
    rect(ctx, tones[r % 3], 0, y, ROOM_WIDTH, 10);
    rect(ctx, "#a97a92", 0, y + 9, ROOM_WIDTH, 1);
    for (let x = (r % 2) * 28; x < ROOM_WIDTH; x += 56) rect(ctx, "#a97a92", x, y, 1, 10);
    rect(ctx, "rgba(255,255,255,0.14)", 0, y, ROOM_WIDTH, 1);
  }
  rect(ctx, "rgba(36,27,54,0.22)", 0, FLOOR_LINE, ROOM_WIDTH, 3);
}

const FONT: Record<string, string[]> = {
  A: ["010", "101", "111", "101", "101"],
  P: ["111", "101", "111", "100", "100"],
  R: ["110", "101", "110", "101", "101"],
  I: ["111", "010", "010", "010", "111"],
  L: ["100", "100", "100", "100", "111"],
  C: ["111", "100", "100", "100", "111"],
  D: ["110", "101", "101", "101", "110"],
  E: ["111", "100", "110", "100", "111"],
  U: ["101", "101", "101", "101", "111"],
  N: ["111", "101", "101", "101", "101"],
  O: ["111", "101", "101", "101", "111"],
};

function text(ctx: Ctx, str: string, x: number, y: number, scale: number, color: string): number {
  let cx = x;
  for (const ch of str) {
    const g = FONT[ch];
    if (!g) {
      cx += 2 * scale;
      continue;
    }
    g.forEach((row, ry) => [...row].forEach((bit, rx) => bit === "1" && rect(ctx, color, cx + rx * scale, y + ry * scale, scale, scale)));
    cx += 4 * scale;
  }
  return cx;
}

const arcNeon: SpriteDef = {
  width: 96,
  height: 14,
  paint(ctx) {
    // a soft halo first, then the tube, then the hot core
    text(ctx, "APRIL ARCADE", 1, 2, 2, "rgba(255,143,181,0.35)");
    text(ctx, "APRIL ARCADE", 2, 2, 2, "rgba(255,143,181,0.35)");
    text(ctx, "APRIL ARCADE", 1, 1, 2, "#ff8fb5");
    text(ctx, "APRIL ARCADE", 1, 1, 1, "#ffe2ec");
    rect(ctx, "#3a2d52", 0, 13, 96, 1);
  },
};

const arcRug: SpriteDef = {
  width: 110,
  height: 14,
  paint(ctx) {
    ellipse(ctx, C.plumLight, 55, 7, 55, 7);
    ellipse(ctx, C.rose, 55, 7, 51, 6);
    ellipse(ctx, C.cream, 55, 7, 46, 5);
    ellipse(ctx, "#c9a6d9", 55, 7, 40, 4);
    for (let i = -30; i <= 30; i += 10) {
      rect(ctx, C.cream, 55 + i, 6, 2, 2);
      rect(ctx, C.rose, 55 + i + 5, 7, 1, 1);
    }
  },
};

const arcTable: SpriteDef = {
  width: 72,
  height: 30,
  paint(ctx) {
    // two chairs, backs outward
    for (const side of [0, 1] as const) {
      const bx = side === 0 ? 0 : 66;
      const sx = side === 0 ? 0 : 58;
      rect(ctx, C.rose, bx, 8, 6, 17);
      rect(ctx, "#a84766", bx, 8, 1, 17);
      rect(ctx, C.rose, sx, 20, 14, 4);
      rect(ctx, "#e283a0", sx, 20, 14, 1);
      rect(ctx, C.woodDark, sx + 1, 24, 2, 6);
      rect(ctx, C.woodDark, sx + 11, 24, 2, 6);
    }
    // the table
    rect(ctx, C.woodDark, 18, 14, 36, 3);
    rect(ctx, C.wood, 18, 14, 36, 1);
    rect(ctx, C.woodDark, 20, 17, 3, 13);
    rect(ctx, C.woodDark, 49, 17, 3, 13);
    // green felt top and a hand of cards
    rect(ctx, FELT, 14, 10, 44, 5);
    rect(ctx, FELT_LIGHT, 14, 10, 44, 1);
    rect(ctx, C.plum, 14, 9, 44, 1);
    rect(ctx, C.white, 26, 8, 4, 5);
    rect(ctx, C.red, 27, 9, 2, 3);
    rect(ctx, C.white, 31, 9, 4, 4);
    rect(ctx, C.yellow, 32, 10, 2, 2);
    rect(ctx, C.white, 40, 8, 4, 5);
    rect(ctx, C.blue, 41, 9, 2, 3);
    rect(ctx, C.plum, 47, 8, 5, 6);
    rect(ctx, C.rose, 48, 9, 3, 4);
  },
};

const arcCouch: SpriteDef = {
  width: 56,
  height: 26,
  paint(ctx) {
    rect(ctx, COUCH_DARK, 4, 0, 48, 13);
    rect(ctx, COUCH, 5, 1, 46, 11);
    rect(ctx, COUCH_LIGHT, 5, 1, 46, 1);
    rect(ctx, COUCH_DARK, 28, 2, 1, 10);
    rect(ctx, COUCH, 3, 12, 50, 9);
    rect(ctx, COUCH_LIGHT, 3, 12, 50, 1);
    rect(ctx, COUCH_DARK, 28, 13, 1, 8);
    // arms
    rect(ctx, COUCH_DARK, 0, 7, 7, 15);
    rect(ctx, COUCH, 1, 8, 5, 13);
    rect(ctx, COUCH_DARK, 49, 7, 7, 15);
    rect(ctx, COUCH, 50, 8, 5, 13);
    // legs and a tiny heart cushion
    rect(ctx, C.woodDark, 3, 22, 3, 4);
    rect(ctx, C.woodDark, 50, 22, 3, 4);
    rect(ctx, C.petal, 38, 5, 5, 5);
    rect(ctx, C.rose, 39, 6, 1, 1);
    rect(ctx, C.rose, 41, 6, 1, 1);
    rect(ctx, C.rose, 40, 8, 1, 1);
  },
};

const arcCabinet: SpriteDef = {
  width: 26,
  height: 50,
  paint(ctx) {
    rect(ctx, C.plumDeep, 1, 0, 24, 50);
    rect(ctx, C.plum, 2, 1, 22, 48);
    rect(ctx, C.plumLight, 2, 1, 1, 48);
    // marquee
    rect(ctx, C.rose, 3, 2, 20, 9);
    rect(ctx, "#ff8fb5", 3, 2, 20, 1);
    text(ctx, "UNO", 7, 4, 1, C.cream);
    // screen: a quartered UNO card
    rect(ctx, C.plumDeep, 4, 13, 18, 17);
    rect(ctx, "#2b2142", 5, 14, 16, 15);
    rect(ctx, "#d8584a", 9, 16, 4, 5);
    rect(ctx, "#f2d05b", 13, 16, 4, 5);
    rect(ctx, "#6fae78", 9, 21, 4, 5);
    rect(ctx, "#5b95cf", 13, 21, 4, 5);
    rect(ctx, "rgba(255,255,255,0.25)", 5, 14, 16, 1);
    // control panel
    rect(ctx, "#4a3a68", 2, 32, 22, 6);
    rect(ctx, C.plumDeep, 6, 34, 1, 3);
    rect(ctx, C.red, 5, 33, 3, 2);
    rect(ctx, C.yellow, 14, 34, 2, 2);
    rect(ctx, C.blue, 18, 34, 2, 2);
    // coin slot and base
    rect(ctx, C.gold, 11, 41, 4, 2);
    rect(ctx, C.plumDeep, 12, 42, 2, 1);
    rect(ctx, C.plumDeep, 3, 46, 20, 4);
  },
};

const arcDoor: SpriteDef = {
  width: 30,
  height: 48,
  paint(ctx) {
    rect(ctx, C.woodDark, 0, 0, 30, 48);
    rect(ctx, C.wood, 2, 2, 26, 46);
    rect(ctx, C.terracotta, 4, 4, 22, 44);
    rect(ctx, "#e6a37c", 4, 4, 22, 1);
    rect(ctx, C.terracottaDark, 7, 8, 16, 14);
    rect(ctx, C.terracotta, 8, 9, 14, 12);
    rect(ctx, C.terracottaDark, 7, 26, 16, 16);
    rect(ctx, C.terracotta, 8, 27, 14, 14);
    // a little heart in the top panel
    for (const [x, y] of [[11, 12], [13, 12], [15, 12], [17, 12], [10, 13], [11, 13], [12, 13], [13, 13], [14, 13], [15, 13], [16, 13], [17, 13], [18, 13], [11, 14], [12, 14], [13, 14], [14, 14], [15, 14], [16, 14], [17, 14], [12, 15], [13, 15], [14, 15], [15, 15], [16, 15], [13, 16], [14, 16], [15, 16], [14, 17]]) rect(ctx, C.petal, x, y, 1, 1);
    // knob
    rect(ctx, C.goldDark, 21, 28, 3, 3);
    rect(ctx, C.gold, 21, 28, 2, 2);
    // welcome strip
    rect(ctx, C.plum, 2, 46, 26, 2);
  },
};

const arcBoard: SpriteDef = {
  width: 78,
  height: 50,
  paint(ctx) {
    rect(ctx, C.woodDark, 0, 0, 78, 46);
    rect(ctx, C.wood, 1, 1, 76, 44);
    rect(ctx, "#2d4a45", 4, 4, 70, 38);
    rect(ctx, "#365a53", 4, 4, 70, 1);
    // chalk doodles in the corners
    for (const [x, y] of [[7, 7], [66, 7], [7, 34], [66, 34]]) {
      rect(ctx, "rgba(239,233,214,0.55)", x, y, 3, 1);
      rect(ctx, "rgba(239,233,214,0.55)", x + 1, y + 1, 1, 2);
    }
    // tray with a stick of chalk
    rect(ctx, C.woodDark, 8, 46, 62, 3);
    rect(ctx, C.wood, 8, 46, 62, 1);
    rect(ctx, C.cream, 52, 44, 8, 2);
    rect(ctx, C.petal, 58, 44, 2, 2);
  },
};

export const ARCADE_SPRITES: Record<string, SpriteDef> = {
  arc_neon: arcNeon,
  arc_rug: arcRug,
  arc_table: arcTable,
  arc_couch: arcCouch,
  arc_cabinet: arcCabinet,
  arc_door: arcDoor,
  arc_board: arcBoard,
};
