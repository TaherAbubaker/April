/**
 * Furniture and backdrop for the Birthday Room: a warm, cosy party room in blush, lilac and gold.
 * Layout follows Taher's sketch: door at the left of the back wall, a wide two-pane window with the DUA<3 banner
 * draped above it, the couch in the middle with the cake table in front, the jukebox on the left, a beanbag on the right.
 */
import { C, ellipse, rect, type Ctx } from "./palette";
import type { SpriteDef } from "./sprites";
import { FLOOR_LINE, ROOM_HEIGHT, ROOM_WIDTH } from "../types";

// Party palette
const PEACH = "#fbe0d2";
const PEACH_DEEP = "#f6d1c3";
const LILAC = "#d9c8ec";
const LILAC_MID = "#c2aae0";
const LILAC_DARK = "#a58dcb";
const TEAL = "#7fd1c7";
const TEAL_DARK = "#56b3a8";
const PINK = "#f0a3b5";
const PINK_DARK = "#d9748f";
const CORAL = "#f08a6c";
const BUTTER = "#f8dc7c";

export const PARTY_COLORS = [PINK, BUTTER, TEAL, LILAC_MID, CORAL] as const;

/** Tiny deterministic scatter, so the confetti never changes between frames or between the two screens. */
function rnd(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function paintBirthdayWall(ctx: Ctx): void {
  rect(ctx, PEACH, 0, 0, ROOM_WIDTH, FLOOR_LINE);
  for (let x = 0; x < ROOM_WIDTH; x += 20) rect(ctx, PEACH_DEEP, x, 4, 10, 94);
  // little gold stars and lilac dots between the stripes
  for (let row = 0; row < 5; row++) {
    for (let x = 10 + (row % 2) * 20; x < ROOM_WIDTH; x += 40) {
      const y = 12 + row * 19;
      rect(ctx, "#f0cf86", x, y, 1, 1);
      rect(ctx, "#f0cf86", x - 1, y + 1, 3, 1);
      rect(ctx, "#f0cf86", x, y + 2, 1, 1);
      rect(ctx, LILAC, x + 20 - 1, y + 1, 2, 2);
    }
  }
  // crown moulding
  rect(ctx, LILAC_DARK, 0, 0, ROOM_WIDTH, 3);
  rect(ctx, C.cream, 0, 3, ROOM_WIDTH, 1);
  rect(ctx, LILAC_MID, 0, 4, ROOM_WIDTH, 1);
  // wainscot in soft lilac with raised panels
  rect(ctx, LILAC, 0, 98, ROOM_WIDTH, 16);
  for (let x = 0; x < ROOM_WIDTH; x += 40) {
    rect(ctx, LILAC_MID, x + 4, 102, 32, 9);
    rect(ctx, "#e6d9f4", x + 4, 102, 32, 1);
    rect(ctx, LILAC_DARK, x + 4, 110, 32, 1);
  }
  rect(ctx, C.cream, 0, 97, ROOM_WIDTH, 2);
  rect(ctx, LILAC_DARK, 0, 114, ROOM_WIDTH, 4);
  rect(ctx, "#8a72b3", 0, 117, ROOM_WIDTH, 1);

  // curly streamers hanging from the top corners
  const ribbon = (x: number, color: string, dark: string, len: number) => {
    for (let i = 0; i < len; i++) {
      const dx = Math.round(Math.sin(i / 2.2) * 2.5);
      rect(ctx, color, x + dx, 4 + i, 2, 1);
      if (i % 2 === 0) rect(ctx, dark, x + dx + 1, 4 + i, 1, 1);
    }
  };
  ribbon(8, PINK, PINK_DARK, 22);
  ribbon(13, BUTTER, "#d8b440", 30);
  ribbon(18, TEAL, TEAL_DARK, 18);
  ribbon(300, TEAL, TEAL_DARK, 24);
  ribbon(305, PINK, PINK_DARK, 31);
  ribbon(310, BUTTER, "#d8b440", 19);
  // a few paper stars on the wall
  const star = (cx: number, cy: number, color: string) => {
    rect(ctx, color, cx, cy - 2, 1, 5);
    rect(ctx, color, cx - 2, cy, 5, 1);
    rect(ctx, color, cx - 1, cy - 1, 3, 3);
  };
  star(30, 84, BUTTER);
  star(284, 52, PINK);
  star(268, 80, TEAL);
}

export function paintBirthdayFloor(ctx: Ctx): void {
  const tones = ["#d9a06f", "#deaa78", "#d29967"];
  const rows = Math.ceil((ROOM_HEIGHT - FLOOR_LINE) / 10);
  for (let r = 0; r < rows; r++) {
    const y = FLOOR_LINE + r * 10;
    rect(ctx, tones[r % 3], 0, y, ROOM_WIDTH, 10);
    rect(ctx, "#b87f52", 0, y + 9, ROOM_WIDTH, 1);
    for (let x = (r % 2) * 28; x < ROOM_WIDTH; x += 56) rect(ctx, "#b87f52", x, y, 1, 10);
    rect(ctx, "rgba(255,255,255,0.14)", 0, y, ROOM_WIDTH, 1);
  }
  rect(ctx, "rgba(59,44,48,0.2)", 0, FLOOR_LINE, ROOM_WIDTH, 3);
  // confetti that never quite got swept up
  const next = rnd(1901);
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(next() * ROOM_WIDTH);
    const y = FLOOR_LINE + 6 + Math.floor(next() * (ROOM_HEIGHT - FLOOR_LINE - 8));
    const color = PARTY_COLORS[Math.floor(next() * PARTY_COLORS.length)];
    if (next() < 0.5) rect(ctx, color, x, y, 2, 1);
    else rect(ctx, color, x, y, 1, 2);
  }
}

// --------------------------------------------------------------------------- pixel letters

const FONT: Record<string, string[]> = {
  H: ["X...X", "X...X", "X...X", "XXXXX", "X...X", "X...X", "X...X"],
  A: [".XXX.", "X...X", "X...X", "XXXXX", "X...X", "X...X", "X...X"],
  P: ["XXXX.", "X...X", "X...X", "XXXX.", "X....", "X....", "X...."],
  Y: ["X...X", "X...X", ".X.X.", "..X..", "..X..", "..X..", "..X.."],
  D: ["XXXX.", "X...X", "X...X", "X...X", "X...X", "X...X", "XXXX."],
  U: ["X...X", "X...X", "X...X", "X...X", "X...X", "X...X", ".XXX."],
  "<": ["...X.", "..X..", ".X...", "X....", ".X...", "..X..", "...X."],
  "3": ["XXXX.", "....X", "....X", ".XXX.", "....X", "....X", "XXXX."],
};

function letter(ctx: Ctx, ch: string, x: number, y: number, color: string, shadow: string): void {
  const rows = FONT[ch];
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      if (row[rx] !== "X") continue;
      rect(ctx, shadow, x + rx + 1, y + ry + 1, 1, 1);
    }
  });
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      if (row[rx] === "X") rect(ctx, color, x + rx, y + ry, 1, 1);
    }
  });
}

function flag(ch: string, body: string, dark: string, light: string): SpriteDef {
  return {
    width: 18,
    height: 22,
    paint(ctx) {
      // the peg and the thread it hangs from
      rect(ctx, "#8a72b3", 8, 0, 2, 2);
      rect(ctx, dark, 1, 1, 16, 1);
      // pennant with a swallow-tail
      rect(ctx, body, 1, 2, 16, 15);
      rect(ctx, light, 1, 2, 16, 1);
      rect(ctx, dark, 1, 16, 16, 1);
      rect(ctx, dark, 0, 2, 1, 15);
      rect(ctx, dark, 17, 2, 1, 15);
      // swallow-tail notch
      for (let i = 0; i < 4; i++) {
        ctx.clearRect(8 - i, 17 + i, 1 + i * 2, 1);
      }
      for (let i = 0; i < 4; i++) {
        rect(ctx, body, 1 + (i === 0 ? 0 : 0), 17 + i, 7 - i, 1);
        rect(ctx, body, 10 + i, 17 + i, 7 - i, 1);
      }
      rect(ctx, dark, 1, 17, 1, 4);
      rect(ctx, dark, 16, 17, 1, 4);
      letter(ctx, ch, 6, 5, C.cream, dark);
    },
  };
}

// --------------------------------------------------------------------------- furniture

/** The string the flags hang from, with tiny pennants in between. 216 x 26; the string sags 16px in the middle. */
export const BANNER_W = 216;
const bannerString: SpriteDef = {
  width: BANNER_W,
  height: 26,
  paint(ctx) {
    const cx = BANNER_W / 2;
    const sag = (x: number) => {
      const t = (x - cx) / (cx - 2);
      return Math.round(16 * (1 - t * t));
    };
    for (let x = 2; x <= BANNER_W - 3; x++) {
      const y = sag(x);
      rect(ctx, "#7b6a9c", x, y, 1, 1);
      rect(ctx, "#9d8cc0", x, y + 1, 1, 1);
    }
    // little triangle pennants hanging between the big flags (flags sit at +/-18, +/-54, +/-90 from the middle)
    const palette = [PINK, BUTTER, TEAL, LILAC_MID, CORAL];
    let k = 0;
    for (let x = 10; x < BANNER_W - 8; x += 8) {
      const fromMid = Math.abs(x - cx);
      const nearFlag = [0, 36, 72].some((d) => Math.abs(fromMid - d) < 11);
      if (nearFlag) continue;
      const y = sag(x) + 2;
      const c = palette[k++ % palette.length];
      for (let i = 0; i < 5; i++) rect(ctx, c, x - 2 + Math.floor(i / 2), y + i, 5 - Math.floor(i / 2) * 2 > 0 ? 5 - Math.floor(i / 2) * 2 : 1, 1);
    }
    // the knots where it is tied to the wall
    for (const x of [2, BANNER_W - 4]) {
      rect(ctx, C.goldDark, x - 1, 0, 4, 4);
      rect(ctx, C.gold, x, 0, 2, 2);
    }
  },
};

const couch: SpriteDef = {
  width: 128,
  height: 47,
  paint(ctx) {
    const D = "#a94566";
    const M = C.rose;
    const L = "#e07c9b";
    // backrest
    rect(ctx, D, 8, 2, 112, 26);
    rect(ctx, D, 10, 0, 108, 2);
    rect(ctx, M, 9, 2, 110, 24);
    rect(ctx, M, 11, 1, 106, 1);
    rect(ctx, L, 11, 2, 106, 2);
    // three back cushions with seams and buttons
    for (const x of [42, 85]) rect(ctx, D, x, 5, 1, 20);
    for (const x of [26, 64, 106]) {
      rect(ctx, D, x, 14, 2, 2);
      rect(ctx, L, x, 14, 1, 1);
    }
    // seat cushions
    rect(ctx, D, 8, 26, 112, 16);
    rect(ctx, M, 9, 27, 110, 13);
    rect(ctx, L, 9, 27, 110, 2);
    for (const x of [45, 83]) rect(ctx, D, x, 28, 1, 12);
    rect(ctx, "#8d3a55", 8, 40, 112, 2);
    // arms
    for (const x of [0, 116]) {
      rect(ctx, D, x, 14, 12, 28);
      rect(ctx, M, x + 1, 15, 10, 25);
      rect(ctx, L, x + 1, 15, 10, 3);
      rect(ctx, "#8d3a55", x, 40, 12, 2);
    }
    // feet
    for (const x of [4, 112]) {
      rect(ctx, C.woodDark, x, 42, 5, 5);
      rect(ctx, C.wood, x, 42, 5, 1);
    }
    for (const x of [52, 72]) rect(ctx, C.woodDark, x, 42, 4, 3);
    // throw pillows: butter star, teal stripes, lilac
    rect(ctx, BUTTER, 16, 11, 14, 14);
    rect(ctx, "#d8b440", 16, 23, 14, 2);
    rect(ctx, C.white, 22, 14, 2, 8);
    rect(ctx, C.white, 19, 17, 8, 2);
    rect(ctx, TEAL, 96, 12, 14, 13);
    rect(ctx, TEAL_DARK, 96, 23, 14, 2);
    for (const y of [14, 18, 22]) rect(ctx, C.cream, 96, y, 14, 1);
    rect(ctx, LILAC_MID, 52, 20, 11, 8);
    rect(ctx, LILAC_DARK, 52, 26, 11, 2);
    rect(ctx, C.cream, 56, 22, 3, 1);
    // a knitted blanket over the right arm
    rect(ctx, BUTTER, 113, 12, 14, 7);
    for (let x = 113; x < 127; x += 3) rect(ctx, "#d8b440", x, 12, 1, 7);
    rect(ctx, "#d8b440", 113, 18, 14, 1);
  },
};

/** Covered table: the cake sits on it. 70 x 30, top surface at the top. */
const table: SpriteDef = {
  width: 70,
  height: 30,
  paint(ctx) {
    rect(ctx, "rgba(59,44,48,0.18)", 3, 26, 64, 4);
    // table top
    rect(ctx, C.goldDark, 2, 0, 66, 9);
    rect(ctx, C.cream, 3, 0, 64, 8);
    rect(ctx, C.white, 3, 0, 64, 1);
    rect(ctx, LILAC, 3, 6, 64, 2);
    // tablecloth drape with scalloped edge
    rect(ctx, PINK, 5, 8, 60, 14);
    rect(ctx, "#f7bccb", 5, 8, 60, 2);
    for (let x = 5; x < 65; x += 6) {
      ellipse(ctx, PINK, x + 3, 22, 3, 2);
      rect(ctx, PINK_DARK, x + 2, 24, 3, 1);
    }
    for (let x = 8; x < 63; x += 12) rect(ctx, C.cream, x, 13, 3, 1);
    rect(ctx, PINK_DARK, 5, 8, 1, 14);
    rect(ctx, PINK_DARK, 64, 8, 1, 14);
    // two little legs peeking out
    for (const x of [8, 58]) rect(ctx, C.woodDark, x, 26, 4, 4);
  },
};

/**
 * The birthday cake: three tiers, the focal point of the room. The art sits in the top of a tall sprite so it rests on
 * the table top in front of the couch (the plate's bottom edge is at row 33 of 58). 46 x 58.
 */
const cake: SpriteDef = {
  width: 46,
  height: 58,
  paint(ctx) {
    const SPONGE = "#f7e2c4";
    const SPONGE_D = "#e4c79a";
    // plate on a little stand
    ellipse(ctx, "#b9c4dc", 23, 32, 22, 3);
    ellipse(ctx, C.white, 23, 31, 21, 2);
    rect(ctx, "#dfe6f2", 4, 31, 38, 1);
    // bottom tier
    rect(ctx, SPONGE, 5, 21, 36, 10);
    rect(ctx, SPONGE_D, 5, 29, 36, 2);
    rect(ctx, SPONGE_D, 5, 21, 1, 10);
    rect(ctx, SPONGE_D, 40, 21, 1, 10);
    rect(ctx, PINK, 4, 19, 38, 4);
    rect(ctx, "#f7bccb", 4, 19, 38, 1);
    for (const x of [6, 12, 18, 25, 31, 37]) {
      rect(ctx, PINK, x, 22, 3, 2 + (x % 3));
      rect(ctx, PINK_DARK, x + 2, 23, 1, 1 + (x % 3));
    }
    for (let x = 7; x < 40; x += 5) {
      rect(ctx, C.white, x, 28, 3, 2);
      rect(ctx, "#fbd9e1", x, 28, 3, 1);
    }
    // middle tier
    rect(ctx, "#fdeed3", 10, 13, 26, 7);
    rect(ctx, SPONGE_D, 10, 18, 26, 2);
    rect(ctx, LILAC, 9, 11, 28, 4);
    rect(ctx, "#e6d9f4", 9, 11, 28, 1);
    for (const x of [11, 16, 22, 28, 33]) {
      rect(ctx, LILAC, x, 14, 3, 2 + (x % 2));
      rect(ctx, LILAC_DARK, x + 2, 15, 1, 1);
    }
    // top tier
    rect(ctx, SPONGE, 15, 7, 16, 5);
    rect(ctx, SPONGE_D, 15, 10, 16, 2);
    rect(ctx, C.white, 14, 5, 18, 3);
    rect(ctx, TEAL, 14, 7, 18, 1);
    for (const x of [16, 21, 26]) rect(ctx, C.white, x, 8, 2, 2 + (x % 2));
    // cherries and strawberries around the tiers
    for (const [x, y] of [[8, 17], [36, 17], [18, 3], [27, 3]] as const) {
      rect(ctx, C.red, x, y, 3, 3);
      rect(ctx, "#f58b7e", x, y, 1, 1);
      rect(ctx, C.leaf, x + 1, y - 1, 1, 1);
    }
    // sprinkles
    for (let i = 0; i < 22; i++) rect(ctx, PARTY_COLORS[i % 5], 7 + ((i * 11) % 32), 22 + (i % 5), 1, 1);
    // candles (the flames are drawn by the scene while they are lit)
    for (const [x, color] of [[19, TEAL], [23, BUTTER], [27, PINK]] as const) {
      rect(ctx, color, x, 3, 2, 3);
      rect(ctx, C.white, x, 3, 1, 1);
    }
  },
};

const jukeboxParty: SpriteDef = {
  width: 28,
  height: 46,
  paint(ctx) {
    rect(ctx, C.woodDark, 3, 44, 22, 2);
    // cabinet with a rounded top
    rect(ctx, C.plumDeep, 8, 0, 12, 1);
    rect(ctx, C.plumDeep, 5, 1, 18, 1);
    rect(ctx, C.plumDeep, 3, 2, 22, 2);
    rect(ctx, C.plumDeep, 1, 4, 26, 40);
    rect(ctx, C.plum, 8, 1, 12, 1);
    rect(ctx, C.plum, 5, 2, 18, 2);
    rect(ctx, C.plum, 3, 4, 22, 39);
    // rainbow arch
    const arch = [PINK, BUTTER, TEAL, LILAC_MID];
    arch.forEach((c, i) => {
      rect(ctx, c, 8 - i, 2 + i, 12 + i * 2, 1);
      rect(ctx, c, 3 + i, 4 + i, 1, 8);
      rect(ctx, c, 24 - i, 4 + i, 1, 8);
    });
    // record window
    rect(ctx, C.plumDeep, 7, 10, 14, 14);
    ellipse(ctx, "#1a1226", 14, 17, 6, 6);
    ellipse(ctx, C.rose, 14, 17, 2, 2);
    rect(ctx, C.white, 9, 12, 2, 1);
    // song selector strip
    rect(ctx, C.plumDeep, 7, 26, 14, 4);
    rect(ctx, BUTTER, 9, 27, 3, 2);
    rect(ctx, TEAL, 13, 27, 3, 2);
    rect(ctx, PINK, 17, 27, 3, 2);
    // speaker grille
    rect(ctx, C.plumLight, 6, 32, 16, 8);
    for (let x = 7; x < 21; x += 2) rect(ctx, C.plumDeep, x, 33, 1, 6);
    rect(ctx, BUTTER, 4, 42, 2, 1);
    rect(ctx, TEAL, 22, 42, 2, 1);
    rect(ctx, "rgba(255,255,255,0.12)", 3, 5, 1, 36);
    // party hat on top
    rect(ctx, BUTTER, 12, -1, 4, 1);
  },
};

const beanbag: SpriteDef = {
  width: 46,
  height: 34,
  paint(ctx) {
    ellipse(ctx, "rgba(59,44,48,0.18)", 23, 31, 22, 3);
    // squishy slumped base and a taller back
    ellipse(ctx, TEAL_DARK, 23, 23, 22, 10);
    ellipse(ctx, TEAL, 23, 21, 21, 9);
    ellipse(ctx, TEAL_DARK, 26, 11, 14, 10);
    ellipse(ctx, TEAL, 26, 10, 13, 9);
    // dimple in the seat
    ellipse(ctx, TEAL_DARK, 20, 19, 9, 3);
    ellipse(ctx, "#6bc4b9", 20, 20, 8, 2);
    // highlights and stitching
    ellipse(ctx, "#a6e8df", 30, 6, 6, 2);
    rect(ctx, "#a6e8df", 8, 16, 5, 1);
    for (let i = 0; i < 8; i++) rect(ctx, TEAL_DARK, 12 + i * 3, 29 - Math.abs(4 - i) / 2, 1, 1);
    // a tiny pink pillow and a star pillow
    rect(ctx, PINK, 5, 17, 8, 7);
    rect(ctx, PINK_DARK, 5, 22, 8, 2);
    rect(ctx, C.cream, 8, 19, 2, 2);
    // a loop handle at the back
    rect(ctx, TEAL_DARK, 37, 3, 3, 1);
    rect(ctx, TEAL_DARK, 36, 4, 1, 3);
    rect(ctx, TEAL_DARK, 40, 4, 1, 3);
  },
};

function balloons(colors: [string, string, string]): SpriteDef {
  return {
    width: 26,
    height: 60,
    paint(ctx) {
      const blob = (cx: number, cy: number, c: string) => {
        ellipse(ctx, c, cx, cy, 6, 8);
        rect(ctx, "rgba(255,255,255,0.45)", cx - 3, cy - 5, 2, 3);
        rect(ctx, "rgba(0,0,0,0.12)", cx + 2, cy + 3, 2, 3);
        rect(ctx, c, cx - 1, cy + 8, 3, 1); // knot
      };
      // strings first
      for (const [sx, ex] of [[7, 12], [13, 13], [19, 14]] as const) {
        const y0 = sx === 13 ? 14 : 22;
        for (let y = y0; y < 54; y++) {
          const t = (y - y0) / (54 - y0);
          rect(ctx, "#8b7a9c", Math.round(sx + (ex - sx) * t), y, 1, 1);
        }
      }
      blob(7, 17, colors[0]);
      blob(19, 17, colors[2]);
      blob(13, 9, colors[1]);
      // weight
      rect(ctx, C.goldDark, 9, 54, 9, 6);
      rect(ctx, C.gold, 9, 54, 9, 4);
      rect(ctx, C.white, 11, 56, 5, 1);
    },
  };
}

const gifts: SpriteDef = {
  width: 36,
  height: 22,
  paint(ctx) {
    rect(ctx, "rgba(59,44,48,0.16)", 1, 20, 34, 2);
    // big pink box with gold ribbon
    rect(ctx, PINK_DARK, 2, 9, 18, 12);
    rect(ctx, PINK, 3, 9, 16, 10);
    rect(ctx, "#f7bccb", 3, 9, 16, 1);
    rect(ctx, C.gold, 10, 9, 2, 12);
    rect(ctx, C.gold, 2, 14, 18, 2);
    rect(ctx, C.gold, 7, 6, 3, 3);
    rect(ctx, C.gold, 12, 6, 3, 3);
    rect(ctx, C.goldDark, 10, 8, 2, 1);
    // small teal box on top-right
    rect(ctx, TEAL_DARK, 21, 11, 12, 10);
    rect(ctx, TEAL, 22, 11, 10, 8);
    rect(ctx, C.white, 26, 11, 2, 10);
    rect(ctx, C.white, 22, 15, 10, 1);
    rect(ctx, C.white, 24, 8, 3, 3);
    rect(ctx, C.white, 28, 8, 3, 3);
    // little yellow box on the big one
    rect(ctx, "#d8b440", 6, 2, 8, 7);
    rect(ctx, BUTTER, 7, 2, 6, 6);
    rect(ctx, C.red, 9, 2, 2, 7);
  },
};

const door: SpriteDef = {
  width: 36,
  height: 58,
  paint(ctx) {
    // frame
    rect(ctx, C.woodDark, 0, 0, 36, 58);
    rect(ctx, "#b87f52", 2, 2, 32, 56);
    rect(ctx, C.wood, 4, 4, 28, 54);
    rect(ctx, C.woodLight, 4, 4, 28, 1);
    // panels
    for (const y of [8, 32]) {
      rect(ctx, C.woodMid, 8, y, 20, 20);
      rect(ctx, C.wood, 9, y + 1, 18, 18);
      rect(ctx, C.woodLight, 9, y + 1, 18, 1);
    }
    // a little wreath of party colours on the upper panel
    ellipse(ctx, TEAL_DARK, 18, 17, 7, 6);
    ellipse(ctx, C.wood, 18, 17, 4, 3);
    for (const [x, y, c] of [[12, 15, PINK], [15, 11, BUTTER], [21, 11, PINK], [25, 15, BUTTER], [24, 21, PINK], [13, 21, BUTTER]] as const) rect(ctx, c, x, y, 2, 2);
    rect(ctx, PINK_DARK, 17, 22, 3, 3); // bow
    // handle
    rect(ctx, C.goldDark, 25, 38, 4, 4);
    rect(ctx, C.gold, 25, 38, 3, 3);
    rect(ctx, "#8a5a2c", 4, 56, 28, 2);
  },
};

/** A two-pane window: the real sky shows through the transparent area; curtains and the sill are drawn on top. */
export const BD_WINDOW_PANE = { x: 9, y: 5, width: 96, height: 31 } as const;
const windowWide: SpriteDef = {
  width: 114,
  height: 46,
  paint(ctx) {
    // outer frame
    rect(ctx, LILAC_DARK, 0, 0, 114, 38);
    rect(ctx, C.cream, 1, 1, 112, 36);
    ctx.clearRect(BD_WINDOW_PANE.x, BD_WINDOW_PANE.y, BD_WINDOW_PANE.width, BD_WINDOW_PANE.height);
    // mullion between the two panes, and a thin frame around the glass
    rect(ctx, C.cream, 55, 4, 4, 33);
    rect(ctx, LILAC_MID, 57, 4, 1, 33);
    rect(ctx, LILAC_DARK, 54, 4, 1, 33);
    rect(ctx, LILAC_DARK, 59, 4, 1, 33);
    rect(ctx, LILAC_MID, 8, 4, 98, 1);
    rect(ctx, LILAC_MID, 8, 36, 98, 1);
    // curtains tied back at each side
    for (const side of [0, 1]) {
      const x0 = side === 0 ? 1 : 105;
      rect(ctx, PINK, x0, 2, 8, 34);
      rect(ctx, "#f7bccb", x0 + (side === 0 ? 1 : 2), 2, 1, 34);
      rect(ctx, PINK_DARK, x0 + (side === 0 ? 6 : 1), 2, 1, 34);
      rect(ctx, PINK_DARK, x0, 22, 8, 2);
      rect(ctx, BUTTER, x0 + 3, 22, 2, 2);
    }
    // pelmet
    rect(ctx, PINK_DARK, 0, 1, 114, 3);
    rect(ctx, PINK, 0, 1, 114, 2);
    for (let x = 2; x < 112; x += 8) rect(ctx, BUTTER, x, 3, 3, 1);
    // sill with a little pot of daisies
    rect(ctx, LILAC_DARK, 0, 38, 114, 4);
    rect(ctx, C.cream, 0, 38, 114, 2);
    rect(ctx, "rgba(59,44,48,0.16)", 2, 42, 110, 2);
    rect(ctx, C.terracotta, 98, 33, 6, 5);
    rect(ctx, C.terracottaDark, 98, 37, 6, 1);
    rect(ctx, C.leaf, 100, 29, 1, 4);
    rect(ctx, C.leaf, 102, 30, 1, 3);
    rect(ctx, C.white, 99, 27, 3, 3);
    rect(ctx, BUTTER, 100, 28, 1, 1);
    rect(ctx, PINK, 102, 28, 3, 3);
  },
};

const rug: SpriteDef = {
  width: 210,
  height: 26,
  paint(ctx) {
    ellipse(ctx, LILAC_DARK, 105, 13, 105, 13);
    ellipse(ctx, C.cream, 105, 13, 100, 12);
    ellipse(ctx, LILAC_MID, 105, 13, 95, 11);
    ellipse(ctx, "#f7d6df", 105, 13, 88, 10);
    ellipse(ctx, "#fbe7ec", 105, 13, 80, 8);
    // a ring of little dots and a few scattered stars
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      rect(ctx, PARTY_COLORS[i % 5], 105 + Math.cos(a) * 91, 13 + Math.sin(a) * 9, 2, 1);
    }
    for (const x of [48, 76, 134, 162]) {
      rect(ctx, BUTTER, x, 12, 1, 3);
      rect(ctx, BUTTER, x - 1, 13, 3, 1);
    }
  },
};

export const BIRTHDAY_SPRITES: Record<string, SpriteDef> = {
  bd_door: door,
  bd_window: windowWide,
  bd_banner: bannerString,
  bd_flag_h: flag("D", PINK, PINK_DARK, "#f7bccb"),
  bd_flag_a: flag("U", BUTTER, "#d8b440", "#fceaa6"),
  bd_flag_p: flag("A", TEAL, TEAL_DARK, "#a6e8df"),
  bd_flag_p2: flag("<", LILAC_MID, LILAC_DARK, "#e6d9f4"),
  bd_flag_y: flag("3", CORAL, "#c96a4e", "#f7b09b"),
  bd_couch: couch,
  bd_table: table,
  bd_cake: cake,
  bd_jukebox: jukeboxParty,
  bd_beanbag: beanbag,
  bd_balloons_a: balloons([PINK, BUTTER, TEAL]),
  bd_balloons_b: balloons([LILAC_MID, CORAL, BUTTER]),
  bd_gifts: gifts,
  bd_rug: rug,
};
