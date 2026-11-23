/**
 * The pieces of the room that grow with its level (see src/features/room/growth.ts):
 * the fern becomes a tree in five stages, and the sofa gets cosier in three looks.
 * Every look keeps the same footprint on the floor, so nothing in the room has to move.
 */
import { C, ellipse, rect, type Ctx } from "./palette";
import { plantFern, sofa, type SpriteDef } from "./sprites";

// ------------------------------------------------------------------ sofa

function throwBlanket(ctx: Ctx) {
  // Folded over the right arm, hanging down the front, with a knitted stripe and a fringe.
  rect(ctx, C.cream, 52, 6, 8, 5);
  rect(ctx, C.cream, 53, 11, 6, 13);
  rect(ctx, C.blue, 52, 8, 8, 1);
  rect(ctx, C.blue, 53, 14, 6, 1);
  rect(ctx, C.blue, 53, 19, 6, 1);
  rect(ctx, C.linenDeep, 52, 10, 8, 1);
  for (const x of [53, 55, 57]) rect(ctx, C.cream, x, 24, 1, 2);
}

function cosySet(ctx: Ctx) {
  // A second pillow beside the pink one, and a little plush heart on the seat.
  rect(ctx, C.blue, 21, 5, 8, 8);
  rect(ctx, C.cream, 21, 8, 8, 1);
  rect(ctx, C.cream, 21, 10, 8, 1);
  rect(ctx, C.plumLight, 21, 11, 8, 2);
  rect(ctx, C.rose, 34, 15, 2, 2);
  rect(ctx, C.rose, 37, 15, 2, 2);
  rect(ctx, C.rose, 34, 16, 5, 2);
  rect(ctx, C.rose, 35, 18, 3, 1);
  rect(ctx, C.blossom, 34, 15, 1, 1);
  // The blanket gets a warmer plaid.
  rect(ctx, C.petal, 53, 16, 6, 1);
  rect(ctx, C.blossom, 53, 21, 6, 1);
}

export const SOFA_TIERS: SpriteDef[] = [
  sofa,
  { width: sofa.width, height: sofa.height, paint: (ctx) => { sofa.paint(ctx); throwBlanket(ctx); } },
  { width: sofa.width, height: sofa.height, paint: (ctx) => { sofa.paint(ctx); throwBlanket(ctx); cosySet(ctx); } },
];

// ------------------------------------------------------------------ fern → tree

function pot(ctx: Ctx, w: number, h: number, potW: number, potH: number) {
  const x = Math.round((potW === w ? 0 : (w - potW) / 2));
  rect(ctx, C.terracottaDark, x - 1, h - potH, potW + 2, 2);
  rect(ctx, C.terracotta, x, h - potH + 2, potW, potH - 2);
  rect(ctx, C.terracottaDark, x, h - 2, potW, 2);
  rect(ctx, "rgba(255,255,255,0.25)", x + 1, h - potH + 2, 1, potH - 5);
  rect(ctx, "#5b3a2e", x, h - potH + 2, potW, 1); // soil
}

/** A fern: a stem with pairs of drooping leaves that get shorter towards the top. */
function fern(ctx: Ctx, w: number, h: number, rows: number, maxLen: number, potW: number, potH: number) {
  const cx = Math.floor(w / 2);
  const top = 3;
  const soil = h - potH;
  rect(ctx, C.leafDark, cx - 1, top + 3, 2, soil - top - 3);
  for (let i = 0; i < rows; i++) {
    const y = soil - 3 - Math.round(((soil - top - 6) * i) / Math.max(1, rows - 1));
    const len = Math.max(3, Math.round(maxLen * (1 - (i / rows) * 0.7)));
    for (const dir of [-1, 1]) {
      const x = dir < 0 ? cx - len : cx + 1;
      rect(ctx, C.leaf, x, y, len, 2);
      rect(ctx, C.leafLight, x, y, len, 1);
      rect(ctx, C.leafDark, dir < 0 ? x : x + len - 1, y + 2, 1, 1); // drooping tip
      rect(ctx, C.leafDark, dir < 0 ? x + 2 : x + len - 3, y + 1, 1, 1);
    }
  }
  rect(ctx, C.leafLight, cx - 2, top, 4, 6);
  rect(ctx, C.leaf, cx - 1, top + 1, 2, 5);
  pot(ctx, w, h, potW, potH);
}

type Blob = readonly [dx: number, dy: number, rx: number, ry: number];

function canopy(ctx: Ctx, cx: number, cy: number, blobs: readonly Blob[]) {
  for (const [dx, dy, rx, ry] of blobs) ellipse(ctx, C.leafDark, cx + dx, cy + dy + 1, rx + 1, ry + 1);
  for (const [dx, dy, rx, ry] of blobs) ellipse(ctx, C.leaf, cx + dx, cy + dy, rx, ry);
  for (const [dx, dy, rx, ry] of blobs) ellipse(ctx, C.leafLight, cx + dx - 1, cy + dy - 2, Math.max(2, rx - 3), Math.max(1, ry - 3));
}

function tree(ctx: Ctx, w: number, h: number, trunkW: number, trunkTop: number, blobs: readonly Blob[], potW: number, potH: number, blossoms: boolean) {
  const cx = Math.floor(w / 2);
  const soil = h - potH;
  rect(ctx, C.woodDark, cx - Math.floor(trunkW / 2), trunkTop, trunkW, soil - trunkTop);
  rect(ctx, C.wood, cx - Math.floor(trunkW / 2), trunkTop, 1, soil - trunkTop);
  // two little branches into the canopy
  rect(ctx, C.woodDark, cx - trunkW - 2, trunkTop + 6, trunkW + 2, 1);
  rect(ctx, C.woodDark, cx + 1, trunkTop + 11, trunkW + 2, 1);
  canopy(ctx, cx, trunkTop - 2, blobs);
  if (blossoms) {
    for (const [x, y] of [[-9, -10], [6, -14], [-3, -4], [10, -2], [-11, 0], [2, -18], [-6, -17], [12, -9]] as const) {
      rect(ctx, C.blossom, cx + x, trunkTop + y, 2, 2);
      rect(ctx, C.cream, cx + x, trunkTop + y, 1, 1);
    }
  }
  pot(ctx, w, h, potW, potH);
}

/** Blossoms that appear as the fern is watered. `a` after 3 waterings, `b` after 10 (see room-scene). */
export interface FernStage extends SpriteDef {
  bloomSpots: { a: Array<[number, number]>; b: Array<[number, number]> };
}

/** Spread blossom spots over a canopy box, using the same pattern at every size. */
function spotsIn(x0: number, y0: number, x1: number, y1: number) {
  const at = (fx: number, fy: number): [number, number] => [Math.round(x0 + (x1 - x0) * fx), Math.round(y0 + (y1 - y0) * fy)];
  const a = [at(0.05, 0.5), at(0.9, 0.62), at(0.5, 0.0)];
  return { a, b: [...a, at(0.25, 0.2), at(0.75, 0.25), at(0.0, 0.95)] };
}

export const FERN_STAGES: FernStage[] = [
  { ...plantFern, bloomSpots: { a: [[1, 7], [12, 10], [7, 1]], b: [[1, 7], [12, 10], [7, 1], [3, 3], [11, 4], [0, 12]] } },
  {
    width: 20,
    height: 34,
    paint: (ctx) => fern(ctx, 20, 34, 5, 8, 12, 9),
    bloomSpots: spotsIn(1, 8, 16, 24),
  },
  {
    width: 26,
    height: 46,
    paint: (ctx) => fern(ctx, 26, 46, 8, 11, 14, 10),
    bloomSpots: spotsIn(2, 8, 21, 34),
  },
  {
    width: 30,
    height: 62,
    paint: (ctx) =>
      tree(ctx, 30, 62, 3, 24, [[0, 0, 10, 8], [-8, 7, 7, 6], [8, 8, 7, 6], [0, -8, 7, 6]], 14, 10, false),
    bloomSpots: spotsIn(3, 8, 24, 30),
  },
  {
    width: 38,
    height: 78,
    paint: (ctx) =>
      tree(ctx, 38, 78, 4, 34, [[0, -2, 13, 10], [-11, 7, 8, 7], [11, 8, 8, 7], [0, -14, 9, 7], [-8, -8, 7, 6], [9, -9, 7, 6]], 16, 11, true),
    bloomSpots: spotsIn(4, 10, 31, 40),
  },
];
