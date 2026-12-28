/**
 * Furniture painters. One painter per catalog `item_key`, drawn at 1 unit = 1 logical pixel
 * with the sprite's top-left at (0,0). Sizes match supabase/migrations furniture_catalog.
 *
 * These are placeholder-quality procedural art, deliberately isolated behind SPRITES so real
 * hand-drawn assets can replace any entry later without touching the scene (see DESIGN_SYSTEM.md).
 */
import { C, ellipse, rect, type Ctx } from "./palette";
import { ARCADE_SPRITES } from "./sprites-arcade";
import { BIRTHDAY_SPRITES } from "./sprites-birthday";
import { MUSEUM_SPRITES } from "./sprites-museum";

export interface SpriteDef {
  width: number;
  height: number;
  paint: (ctx: Ctx) => void;
}

function books(ctx: Ctx, rowBottom: number, startX: number, list: Array<[w: number, h: number, color: string]>) {
  let x = startX;
  for (const [w, h, color] of list) {
    rect(ctx, color, x, rowBottom - h, w, h);
    rect(ctx, "rgba(255,255,255,0.28)", x, rowBottom - h, 1, h); // spine highlight
    x += w;
  }
}

const bookshelf: SpriteDef = {
  width: 30,
  height: 56,
  paint(ctx) {
    rect(ctx, C.woodDark, 0, 0, 30, 56);
    rect(ctx, C.woodMid, 2, 2, 26, 50);
    for (const y of [14, 28, 42]) {
      rect(ctx, C.woodLight, 1, y, 28, 2);
      rect(ctx, C.wood, 1, y + 2, 28, 1);
    }
    rect(ctx, C.woodLight, 0, 52, 30, 4);
    books(ctx, 14, 3, [[3, 10, C.rose], [2, 8, C.sun], [3, 11, C.leaf], [2, 9, C.blue], [4, 10, C.petal], [2, 7, C.terracotta], [3, 10, C.plumLight], [2, 8, C.blossom]]);
    books(ctx, 28, 3, [[2, 9, C.blue], [3, 10, C.sun], [3, 8, C.rose], [2, 11, C.leafDark], [3, 9, C.cream], [4, 10, C.plumLight]]);
    // a little trinket box on the middle shelf
    rect(ctx, C.gold, 21, 22, 6, 6);
    rect(ctx, C.goldDark, 21, 25, 6, 1);
    books(ctx, 42, 3, [[4, 10, C.terracotta], [2, 9, C.cream], [3, 11, C.leaf], [3, 8, C.blossom], [2, 10, C.blue], [3, 9, C.sun], [3, 10, C.rose]]);
    // bottom row: stacked, lying flat
    rect(ctx, C.blue, 3, 48, 14, 4);
    rect(ctx, C.cream, 3, 49, 14, 1);
    rect(ctx, C.rose, 5, 44, 11, 4);
    rect(ctx, C.cream, 5, 45, 11, 1);
    rect(ctx, C.leaf, 19, 46, 3, 6);
    rect(ctx, C.petal, 23, 47, 3, 5);
  },
};

export const plantFern: SpriteDef = {
  width: 16,
  height: 26,
  paint(ctx) {
    rect(ctx, C.leafDark, 7, 8, 2, 10);
    for (const [x, y, w] of [[1, 13, 6], [2, 10, 5], [3, 7, 4], [9, 13, 6], [9, 10, 5], [9, 7, 4]] as const) {
      rect(ctx, C.leaf, x, y, w, 2);
      rect(ctx, C.leafLight, x, y, w, 1);
    }
    rect(ctx, C.leafLight, 6, 3, 4, 5);
    rect(ctx, C.leaf, 7, 4, 2, 4);
    rect(ctx, C.terracottaDark, 3, 17, 10, 2);
    rect(ctx, C.terracotta, 4, 19, 8, 7);
    rect(ctx, C.terracottaDark, 4, 24, 8, 2);
    rect(ctx, "rgba(255,255,255,0.25)", 5, 19, 1, 5);
  },
};

export const sofa: SpriteDef = {
  width: 60,
  height: 28,
  paint(ctx) {
    rect(ctx, C.sofaDark, 5, 0, 50, 14);
    rect(ctx, C.sofa, 6, 1, 48, 12);
    rect(ctx, C.sofaLight, 6, 1, 48, 2);
    // seat cushion
    rect(ctx, C.sofaDark, 6, 12, 48, 12);
    rect(ctx, C.sofa, 6, 12, 48, 9);
    rect(ctx, C.sofaLight, 6, 12, 48, 2);
    rect(ctx, C.sofaDark, 29, 13, 2, 8); // cushion seam
    // arms
    for (const x of [0, 52]) {
      rect(ctx, C.sofaDark, x, 8, 8, 18);
      rect(ctx, C.sofa, x + 1, 9, 6, 16);
      rect(ctx, C.sofaLight, x + 1, 9, 6, 2);
    }
    // legs
    rect(ctx, C.woodDark, 4, 26, 3, 2);
    rect(ctx, C.woodDark, 53, 26, 3, 2);
    // pillows
    rect(ctx, C.petal, 11, 4, 9, 9);
    rect(ctx, C.blossom, 11, 11, 9, 2);
    rect(ctx, C.rose, 14, 7, 1, 1);
    rect(ctx, C.rose, 16, 7, 1, 1);
    rect(ctx, C.rose, 14, 8, 3, 1);
    rect(ctx, C.rose, 15, 9, 1, 1);
    rect(ctx, C.sun, 41, 5, 8, 8);
    rect(ctx, C.terracotta, 41, 11, 8, 2);
  },
};

const photoWall: SpriteDef = {
  width: 34,
  height: 30,
  paint(ctx) {
    // large landscape frame
    rect(ctx, C.woodDark, 2, 2, 16, 20);
    rect(ctx, C.cream, 3, 3, 14, 18);
    rect(ctx, C.sky, 4, 4, 12, 10);
    rect(ctx, C.sun, 12, 5, 3, 3);
    rect(ctx, C.leaf, 4, 11, 12, 3);
    rect(ctx, C.leafDark, 4, 13, 12, 1);
    rect(ctx, C.petal, 4, 14, 12, 6);
    rect(ctx, C.rose, 9, 16, 2, 2);
    // small heart frame
    rect(ctx, C.wood, 21, 3, 11, 11);
    rect(ctx, C.petal, 22, 4, 9, 9);
    for (const [x, y, w] of [[23, 6, 2], [27, 6, 2], [23, 7, 6], [24, 8, 4], [25, 9, 2]] as const) rect(ctx, C.rose, x, y, w, 1);
    // small night frame
    rect(ctx, C.woodDark, 19, 17, 13, 11);
    rect(ctx, C.plum, 20, 18, 11, 9);
    rect(ctx, C.sun, 27, 19, 2, 2);
    for (const [x, y] of [[22, 20], [24, 23], [29, 24], [21, 25]] as const) rect(ctx, C.cream, x, y, 1, 1);
    // string
    rect(ctx, C.linenDeep, 9, 0, 1, 2);
    rect(ctx, C.linenDeep, 26, 0, 1, 3);
  },
};

const floorLamp: SpriteDef = {
  width: 8,
  height: 42,
  paint(ctx) {
    rect(ctx, C.goldDark, 3, 10, 2, 30);
    rect(ctx, C.gold, 3, 10, 1, 30);
    rect(ctx, C.woodDark, 1, 40, 6, 2);
    rect(ctx, C.sun, 2, 2, 4, 2);
    rect(ctx, C.sun, 1, 4, 6, 3);
    rect(ctx, C.yellow, 0, 7, 8, 3);
    rect(ctx, "rgba(255,255,255,0.45)", 2, 3, 1, 6);
    rect(ctx, C.goldDark, 0, 9, 8, 1);
  },
};

const arcade: SpriteDef = {
  width: 24,
  height: 48,
  paint(ctx) {
    rect(ctx, C.plumDeep, 1, 0, 22, 48);
    rect(ctx, C.plum, 2, 1, 20, 46);
    // marquee
    rect(ctx, C.rose, 3, 2, 18, 6);
    for (const x of [5, 8, 11, 14, 17]) rect(ctx, C.cream, x, 4, 2, 2);
    // screen
    rect(ctx, C.plumDeep, 4, 10, 16, 14);
    rect(ctx, C.screen, 5, 11, 14, 12);
    for (const [x, y] of [[8, 14], [10, 14], [12, 14], [14, 14], [9, 16], [13, 16]] as const) rect(ctx, C.plumDeep, x, y, 1, 1);
    rect(ctx, C.plumDeep, 11, 20, 3, 1);
    rect(ctx, "rgba(255,255,255,0.3)", 5, 11, 14, 1);
    // control panel
    rect(ctx, C.plumLight, 2, 26, 20, 8);
    rect(ctx, C.plumDeep, 8, 26, 2, 4);
    rect(ctx, C.red, 7, 24, 4, 3);
    rect(ctx, C.sun, 14, 29, 2, 2);
    rect(ctx, C.leaf, 18, 29, 2, 2);
    // coin slot
    rect(ctx, C.plumDeep, 9, 38, 6, 6);
    rect(ctx, C.sun, 11, 39, 2, 3);
    rect(ctx, C.plumDeep, 0, 46, 24, 2);
  },
};

const trophyShelf: SpriteDef = {
  width: 36,
  height: 14,
  paint(ctx) {
    rect(ctx, C.woodLight, 0, 10, 36, 3);
    rect(ctx, C.wood, 0, 12, 36, 1);
    rect(ctx, C.woodDark, 3, 13, 2, 1);
    rect(ctx, C.woodDark, 31, 13, 2, 1);
    // cup
    rect(ctx, C.gold, 5, 2, 7, 5);
    rect(ctx, C.goldDark, 5, 6, 7, 1);
    rect(ctx, C.gold, 3, 3, 2, 2);
    rect(ctx, C.gold, 12, 3, 2, 2);
    rect(ctx, C.goldDark, 8, 7, 2, 2);
    rect(ctx, C.goldDark, 6, 9, 6, 1);
    // ball
    ellipse(ctx, C.blossom, 20, 6, 3, 3);
    rect(ctx, C.petal, 19, 4, 1, 1);
    rect(ctx, C.goldDark, 18, 9, 5, 1);
    // small cup
    rect(ctx, C.gold, 27, 4, 5, 4);
    rect(ctx, C.goldDark, 27, 7, 5, 1);
    rect(ctx, C.goldDark, 29, 8, 1, 1);
    rect(ctx, C.goldDark, 27, 9, 5, 1);
  },
};

const deskSetup: SpriteDef = {
  width: 56,
  height: 46,
  paint(ctx) {
    // chair
    rect(ctx, C.plumLight, 1, 12, 4, 19);
    rect(ctx, C.plum, 2, 13, 2, 17);
    rect(ctx, C.plumLight, 2, 29, 12, 3);
    rect(ctx, C.plumDeep, 7, 32, 2, 10);
    rect(ctx, C.plumDeep, 2, 42, 12, 2);
    rect(ctx, C.plumDeep, 2, 44, 2, 1);
    rect(ctx, C.plumDeep, 12, 44, 2, 1);
    // desk
    rect(ctx, C.woodLight, 16, 26, 40, 3);
    rect(ctx, C.wood, 16, 28, 40, 2);
    rect(ctx, C.woodDark, 18, 30, 3, 16);
    rect(ctx, C.woodDark, 51, 30, 3, 16);
    rect(ctx, C.woodDark, 38, 30, 13, 12);
    rect(ctx, C.woodMid, 39, 31, 11, 10);
    rect(ctx, C.goldDark, 43, 34, 3, 1);
    // pc tower
    rect(ctx, C.plumLight, 17, 15, 7, 11);
    rect(ctx, C.plum, 18, 16, 5, 9);
    rect(ctx, C.leaf, 19, 18, 1, 1);
    // monitor
    rect(ctx, C.plumDeep, 31, 21, 6, 5);
    rect(ctx, C.plumDeep, 25, 5, 24, 17);
    rect(ctx, C.plum, 26, 6, 22, 15);
    rect(ctx, C.sky, 27, 7, 20, 10);
    rect(ctx, C.leaf, 27, 15, 20, 5);
    rect(ctx, C.leafDark, 27, 17, 20, 3);
    rect(ctx, C.sun, 41, 8, 3, 3);
    rect(ctx, C.cream, 31, 12, 2, 3);
    rect(ctx, C.rose, 33, 13, 2, 2);
    rect(ctx, C.rose, 38, 14, 3, 1);
    // keyboard + mug
    rect(ctx, C.cream, 28, 24, 16, 2);
    rect(ctx, C.linenDeep, 29, 25, 14, 1);
    rect(ctx, C.cream, 47, 21, 5, 5);
    rect(ctx, C.rose, 47, 21, 5, 1);
    rect(ctx, C.cream, 52, 22, 1, 3);
  },
};

const DIGITS: Record<string, readonly string[]> = {
  "0": ["111", "101", "101", "101", "111"],
  "1": ["010", "110", "010", "010", "111"],
  "2": ["111", "001", "111", "100", "111"],
  "3": ["111", "001", "111", "001", "111"],
  "4": ["101", "101", "111", "001", "001"],
  "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"],
  "7": ["111", "001", "010", "010", "010"],
  "8": ["111", "101", "111", "101", "111"],
  "9": ["111", "101", "111", "001", "111"],
};

/** The wall calendar shows today's date, drawn when the room opens. */
const calendar: SpriteDef = {
  width: 18,
  height: 22,
  paint(ctx) {
    rect(ctx, C.linenDeep, 0, 0, 18, 22);
    rect(ctx, C.cream, 1, 1, 16, 20);
    rect(ctx, C.rose, 1, 1, 16, 5);
    rect(ctx, C.plumDeep, 4, 0, 2, 3);
    rect(ctx, C.plumDeep, 12, 0, 2, 3);
    const text = String(new Date().getDate());
    const w = text.length * 7 - 1; // 3px digits scaled x2, 1px gap
    let x = Math.floor((18 - w) / 2);
    for (const ch of text) {
      DIGITS[ch].forEach((row, dy) => {
        for (let dx = 0; dx < 3; dx++) if (row[dx] === "1") rect(ctx, C.plumDeep, x + dx * 2, 9 + dy * 2, 2, 2);
      });
      x += 7;
    }
    rect(ctx, C.rose, 3, 19, 12, 1);
  },
};

const rugRound: SpriteDef = {
  width: 100,
  height: 14,
  paint(ctx) {
    ellipse(ctx, C.rose, 50, 7, 50, 6);
    ellipse(ctx, C.blossom, 50, 7, 47, 6);
    ellipse(ctx, C.cream, 50, 7, 41, 5);
    ellipse(ctx, C.petal, 50, 7, 36, 4);
    for (const x of [22, 34, 46, 58, 70, 78]) rect(ctx, C.blossom, x, 7, 2, 1);
    ellipse(ctx, C.blossom, 50, 7, 18, 2);
  },
};

/** Window frame with a transparent pane; the sky is drawn behind it by the scene. */
export const WINDOW_PANE = { x: 3, y: 3, width: 38, height: 29 } as const;

const windowDay: SpriteDef = {
  width: 44,
  height: 38,
  paint(ctx) {
    rect(ctx, C.linenDeep, 0, 0, 44, 35);
    rect(ctx, C.cream, 1, 1, 42, 33);
    ctx.clearRect(WINDOW_PANE.x, WINDOW_PANE.y, WINDOW_PANE.width, WINDOW_PANE.height);
    // muntins
    rect(ctx, C.cream, 21, 3, 2, 29);
    rect(ctx, C.cream, 3, 16, 38, 2);
    rect(ctx, C.linenDeep, 21, 3, 1, 29);
    // curtains
    rect(ctx, C.blossom, 3, 3, 6, 29);
    rect(ctx, C.petal, 4, 3, 1, 29);
    rect(ctx, C.rose, 7, 3, 1, 29);
    rect(ctx, C.blossom, 35, 3, 6, 29);
    rect(ctx, C.petal, 36, 3, 1, 29);
    rect(ctx, C.rose, 39, 3, 1, 29);
    rect(ctx, C.rose, 0, 2, 44, 2);
    // sill
    rect(ctx, C.linenDeep, 0, 34, 44, 4);
    rect(ctx, C.cream, 0, 34, 44, 2);
  },
};

const jukebox: SpriteDef = {
  width: 22,
  height: 36,
  paint(ctx) {
    // feet
    rect(ctx, C.woodDark, 2, 33, 18, 3);
    rect(ctx, C.wood, 2, 33, 18, 1);
    // cabinet with a rounded top
    rect(ctx, C.plumDeep, 5, 1, 12, 1);
    rect(ctx, C.plumDeep, 3, 2, 16, 1);
    rect(ctx, C.plumDeep, 2, 3, 18, 2);
    rect(ctx, C.plumDeep, 1, 5, 20, 28);
    rect(ctx, C.plum, 5, 2, 12, 1);
    rect(ctx, C.plum, 3, 3, 16, 2);
    rect(ctx, C.plum, 2, 5, 18, 27);
    // lit trim around the arch
    rect(ctx, C.gold, 6, 2, 10, 1);
    rect(ctx, C.rose, 4, 3, 2, 1);
    rect(ctx, C.rose, 16, 3, 2, 1);
    rect(ctx, C.goldDark, 3, 5, 1, 4);
    rect(ctx, C.goldDark, 18, 5, 1, 4);
    // the window with a record in it
    rect(ctx, C.plumDeep, 4, 5, 14, 12);
    rect(ctx, C.plumLight, 5, 6, 12, 10);
    ellipse(ctx, C.plumDeep, 11, 11, 5, 4);
    ellipse(ctx, C.cream, 11, 11, 4, 3);
    rect(ctx, C.rose, 10, 10, 2, 2);
    rect(ctx, C.white, 8, 8, 2, 1);
    // buttons and coin slot
    rect(ctx, C.red, 4, 18, 3, 2);
    rect(ctx, C.blue, 15, 18, 3, 2);
    rect(ctx, C.goldDark, 9, 18, 4, 1);
    rect(ctx, C.gold, 9, 19, 4, 1);
    // speaker grille
    rect(ctx, C.plumDeep, 4, 21, 14, 11);
    for (const y of [22, 24, 26, 28, 30]) rect(ctx, C.plumLight, 5, y, 12, 1);
    // soft highlight on the left edge
    rect(ctx, "rgba(255,255,255,0.16)", 2, 6, 1, 26);
  },
};

const catBed: SpriteDef = {
  width: 24,
  height: 9,
  paint(ctx) {
    ellipse(ctx, C.rose, 12, 5, 12, 4);
    ellipse(ctx, C.blossom, 12, 4, 11, 3);
    ellipse(ctx, C.petal, 12, 4, 8, 2);
    rect(ctx, C.cream, 6, 4, 2, 1);
    rect(ctx, C.rose, 11, 3, 1, 1);
    rect(ctx, C.rose, 13, 3, 1, 1);
    rect(ctx, C.rose, 12, 4, 1, 1);
  },
};

export const SPRITES: Record<string, SpriteDef> = {
  rug_round: rugRound,
  bookshelf,
  plant_fern: plantFern,
  jukebox,
  cat_bed: catBed,
  window_day: windowDay,
  sofa,
  photo_wall: photoWall,
  floor_lamp: floorLamp,
  arcade,
  trophy_shelf: trophyShelf,
  desk_setup: deskSetup,
  calendar,
  ...ARCADE_SPRITES,
  ...MUSEUM_SPRITES,
  ...BIRTHDAY_SPRITES,
};

/** Visible stand-in for an item whose artwork doesn't exist yet. Loud on purpose. */
export function fallbackSprite(width: number, height: number): SpriteDef {
  return {
    width,
    height,
    paint(ctx) {
      rect(ctx, C.blossom, 0, 0, width, height);
      rect(ctx, C.cream, 1, 1, width - 2, height - 2);
      rect(ctx, C.rose, Math.floor(width / 2) - 1, 2, 2, Math.max(1, height - 4));
    },
  };
}
