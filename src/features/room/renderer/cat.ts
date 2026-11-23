/**
 * Lucky the cat: procedural pixel frames in the same style and palette as the avatars and furniture.
 * Drawn facing right on a 16x14 canvas with the paws on the bottom edge; the scene flips them.
 * Swap any painter for hand-drawn art later without touching the scene.
 */
import { C, rect, type Ctx } from "./palette";

export type CatFrame =
  | "sit0" | "sit1" | "purr" | "walk0" | "walk1" | "sleep0" | "sleep1" | "loaf" | "stretch" | "play0" | "play1"
  | "groom0" | "groom1";

export const CAT_FRAMES: readonly CatFrame[] = [
  "sit0", "sit1", "purr", "walk0", "walk1", "sleep0", "sleep1", "loaf", "stretch", "play0", "play1", "groom0", "groom1",
];
/** 4 spare rows on top give hats room above the ears. */
export const CAT_HEADROOM = 4;
export const CAT_SIZE = { width: 16, height: 14 + CAT_HEADROOM } as const;

// Lucky is a tortoiseshell: near-black fur mottled with orange, amber eyes, a pale pink-and-white front paw.
const FUR = "#3a3035";
const FUR_HI = "#51444b";
const PATCH = "#d98a3e";
const PATCH_DK = "#b5651f";
const PAW = "#fff0dc";
const TOES = "#f3b6bf";
const EAR = C.blossom;
const EYE = "#f2c14e";
const PUPIL = "#1e171b";
const LID = "#8d7b84"; // closed eyes must read against dark fur
const NOSE = "#e7889f";

function face(ctx: Ctx, x: number, y: number, opts: { closed?: boolean } = {}) {
  // x,y = top-left of the head block (6 wide). Ears, eye, muzzle, nose.
  rect(ctx, FUR, x, y, 6, 5);
  rect(ctx, FUR, x, y - 1, 2, 1);
  rect(ctx, FUR, x + 4, y - 1, 2, 1);
  rect(ctx, EAR, x + 1, y - 1, 1, 1);
  rect(ctx, PATCH, x + 5, y - 1, 1, 1); // one orange ear
  rect(ctx, PATCH, x + 3, y + 3, 3, 2); // orange muzzle
  rect(ctx, PATCH_DK, x + 2, y, 1, 2); // the blaze between her eyes
  rect(ctx, FUR_HI, x, y + 1, 1, 2);
  if (opts.closed) rect(ctx, LID, x + 3, y + 2, 2, 1);
  else {
    rect(ctx, EYE, x + 3, y + 1, 1, 1);
    rect(ctx, PUPIL, x + 3, y + 2, 1, 1);
  }
  rect(ctx, NOSE, x + 5, y + 2, 1, 1);
}

function sitting(ctx: Ctx, opts: { tail?: 0 | 1; closed?: boolean; paw?: 0 | 1 | 2; groom?: 0 | 1 } = {}) {
  const tail = opts.tail ?? 0;
  // tail
  rect(ctx, FUR, 1, 9, 2, 4);
  if (tail === 0) rect(ctx, FUR, 0, 10, 1, 3);
  else rect(ctx, FUR, 0, 8, 2, 2);
  rect(ctx, PATCH_DK, 1, 11, 2, 1);
  rect(ctx, PATCH, 0, tail === 0 ? 11 : 8, 1, 2);
  // haunch + back
  rect(ctx, FUR, 2, 8, 7, 5);
  rect(ctx, PATCH, 3, 8, 2, 3);
  rect(ctx, PATCH_DK, 3, 10, 1, 1);
  rect(ctx, FUR_HI, 5, 9, 1, 2);
  rect(ctx, FUR, 6, 4, 4, 9);
  rect(ctx, PATCH, 6, 5, 2, 2);
  rect(ctx, PATCH, 7, 9, 2, 2);
  // head (lowered while grooming)
  const headY = opts.groom === undefined ? 1 : 2 + opts.groom;
  face(ctx, 8, headY, { closed: opts.closed || opts.groom !== undefined });
  if (opts.groom === 1) rect(ctx, TOES, 12, headY + 3, 1, 1); // tongue
  // front legs and paws: the near front paw is pale pink and white
  rect(ctx, PAW, 9, 10, 2, 3);
  rect(ctx, TOES, 9, 12, 2, 1);
  rect(ctx, FUR_HI, 3, 12, 3, 1);
  rect(ctx, FUR, 11, 12, 1, 1);
  if (opts.paw) {
    // one front paw lifted to bat at something
    rect(ctx, FUR, 11, opts.paw === 1 ? 6 : 8, 1, 3);
    rect(ctx, PAW, 11, opts.paw === 1 ? 5 : 7, 2, 2);
  }
  if (opts.groom !== undefined) {
    // paw raised to the mouth
    rect(ctx, FUR, 11, 6 + opts.groom, 1, 4);
    rect(ctx, PAW, 11, 5 + opts.groom, 2, 2);
  }
}

function walking(ctx: Ctx, step: 0 | 1) {
  rect(ctx, FUR, 2, 5, 9, 5);
  rect(ctx, PATCH, 4, 5, 2, 3);
  rect(ctx, PATCH_DK, 8, 6, 2, 1);
  rect(ctx, FUR_HI, 3, 9, 7, 1);
  // tail up
  rect(ctx, FUR, 1, 3, 1, 5);
  rect(ctx, FUR, 0, 2, 2, 1);
  rect(ctx, PATCH, 1, 4, 1, 2);
  face(ctx, 10, 3);
  const long = (x: number, white = false) => { rect(ctx, white ? PAW : FUR, x, 10, 2, 3); rect(ctx, white ? TOES : FUR_HI, x, 13, 2, 1); };
  const short = (x: number, white = false) => { rect(ctx, white ? PAW : FUR, x, 10, 2, 2); rect(ctx, white ? TOES : FUR_HI, x, 12, 2, 1); };
  if (step === 0) { long(3); short(5); short(9); long(11, true); }
  else { short(3); long(5); long(9, true); short(11); }
}

function curled(ctx: Ctx, breathe: 0 | 1, headUp: boolean) {
  const top = breathe ? 6 : 7;
  rect(ctx, FUR, 2, top, 12, 13 - top);
  rect(ctx, FUR, 3, top - 1, 10, 1);
  rect(ctx, PATCH, 4, top, 3, 3);
  rect(ctx, PATCH_DK, 8, top + 1, 2, 2);
  rect(ctx, FUR_HI, 11, top + 1, 1, 2);
  rect(ctx, FUR_HI, 3, 12, 10, 1);
  rect(ctx, PATCH, 2, 11, 3, 1); // tail wrapped around the front
  rect(ctx, PAW, 8, 11, 2, 2); // the pale paw tucked under her chin
  if (headUp) {
    face(ctx, 9, 3);
  } else {
    // head tucked in, eyes closed
    rect(ctx, FUR, 10, 8, 5, 4);
    rect(ctx, FUR, 10, 7, 1, 1);
    rect(ctx, FUR, 14, 7, 1, 1);
    rect(ctx, PATCH, 14, 7, 1, 1);
    rect(ctx, PATCH, 12, 11, 3, 1);
    rect(ctx, LID, 12, 10, 2, 1);
    rect(ctx, NOSE, 14, 10, 1, 1);
  }
}

function stretching(ctx: Ctx) {
  // rear up, front paws reaching forward, chest low
  rect(ctx, FUR, 0, 2, 2, 4);
  rect(ctx, PATCH, 0, 3, 2, 1);
  rect(ctx, FUR, 2, 4, 4, 8);
  rect(ctx, PATCH, 3, 5, 2, 3);
  rect(ctx, FUR, 5, 6, 5, 4);
  rect(ctx, PATCH_DK, 6, 7, 2, 1);
  rect(ctx, FUR, 9, 8, 3, 4);
  rect(ctx, FUR_HI, 3, 12, 3, 1);
  rect(ctx, PAW, 9, 12, 7, 1);
  rect(ctx, TOES, 13, 12, 3, 1);
  rect(ctx, FUR, 9, 11, 6, 1);
  face(ctx, 10, 7, { closed: true });
}

/** Where the head sits in each frame (top-left of its 6-wide block), so accessories follow it. */
const HEAD: Record<CatFrame, [number, number]> = {
  sit0: [8, 1], sit1: [8, 1], purr: [8, 1], play0: [8, 1], play1: [8, 1],
  groom0: [8, 2], groom1: [8, 3],
  walk0: [10, 3], walk1: [10, 3],
  loaf: [9, 3],
  sleep0: [10, 8], sleep1: [10, 8],
  stretch: [10, 7],
};

export const CAT_ACCESSORY_KEYS = ["collar_red", "bow_pink", "bandana_blue", "party_hat", "flower_crown", "crown_gold", "scarf_knit", "headphones", "halo"] as const;
export type CatAccessoryKey = (typeof CAT_ACCESSORY_KEYS)[number];

export function isCatAccessory(key: string | null | undefined): key is CatAccessoryKey {
  return !!key && (CAT_ACCESSORY_KEYS as readonly string[]).includes(key);
}

function accessory(ctx: Ctx, key: CatAccessoryKey, hx: number, hy: number, sleeping: boolean) {
  const neck = sleeping ? hy + 3 : hy + 5;
  switch (key) {
    case "collar_red":
      rect(ctx, C.red, hx, neck, 4, 1);
      rect(ctx, C.gold, hx + 3, neck + 1, 1, 1); // bell
      break;
    case "bandana_blue":
      rect(ctx, C.blue, hx, neck, 5, 1);
      rect(ctx, C.blue, hx + 1, neck + 1, 3, 1);
      rect(ctx, C.blue, hx + 2, neck + 2, 1, 1);
      rect(ctx, C.white, hx + 1, neck, 1, 1);
      rect(ctx, C.white, hx + 3, neck + 1, 1, 1);
      break;
    case "bow_pink":
      rect(ctx, C.blossom, hx + 4, hy - 3, 2, 3);
      rect(ctx, C.blossom, hx + 1, hy - 3, 2, 3);
      rect(ctx, C.rose, hx + 3, hy - 2, 1, 1);
      rect(ctx, C.petal, hx + 1, hy - 3, 1, 1);
      break;
    case "party_hat":
      rect(ctx, C.yellow, hx + 2, hy - 5, 2, 1);
      rect(ctx, C.rose, hx + 2, hy - 4, 2, 1);
      rect(ctx, C.blue, hx + 1, hy - 3, 4, 1);
      rect(ctx, C.rose, hx + 1, hy - 2, 4, 1);
      rect(ctx, C.red, hx + 1, hy - 1, 4, 1);
      break;
    case "flower_crown":
      rect(ctx, C.leaf, hx, hy - 1, 6, 1);
      rect(ctx, C.blossom, hx + 1, hy - 2, 1, 1);
      rect(ctx, C.white, hx + 3, hy - 2, 1, 1);
      rect(ctx, C.yellow, hx + 5, hy - 2, 1, 1);
      rect(ctx, C.leafLight, hx + 2, hy - 1, 1, 1);
      break;
    case "scarf_knit":
      rect(ctx, C.red, hx - 1, neck, 6, 1);
      rect(ctx, C.cream, hx - 1, neck + 1, 6, 1);
      rect(ctx, C.red, hx - 1, neck + 2, 2, 2); // the end hanging down
      rect(ctx, C.cream, hx - 1, neck + 3, 2, 1);
      break;
    case "headphones":
      rect(ctx, C.rose, hx, hy - 2, 6, 1); // band over the head (bright, so it shows on dark fur)
      rect(ctx, C.rose, hx - 1, hy - 1, 1, 3); // ear cups
      rect(ctx, C.rose, hx + 6, hy - 1, 1, 3);
      rect(ctx, C.blossom, hx - 1, hy, 1, 1);
      rect(ctx, C.blossom, hx + 6, hy, 1, 1);
      break;
    case "halo":
      rect(ctx, C.yellow, hx + 1, hy - 4, 4, 1);
      rect(ctx, C.gold, hx, hy - 3, 1, 1);
      rect(ctx, C.gold, hx + 5, hy - 3, 1, 1);
      rect(ctx, C.yellow, hx + 1, hy - 2, 4, 1);
      break;
    case "crown_gold":
      rect(ctx, C.gold, hx + 1, hy - 2, 4, 2);
      rect(ctx, C.gold, hx + 1, hy - 3, 1, 1);
      rect(ctx, C.gold, hx + 3, hy - 3, 1, 1);
      rect(ctx, C.gold, hx + 5, hy - 3, 1, 1);
      rect(ctx, C.red, hx + 2, hy - 1, 1, 1);
      rect(ctx, C.blue, hx + 4, hy - 1, 1, 1);
      break;
  }
}

export function paintCat(ctx: Ctx, frame: CatFrame, wearing: string | null = null): void {
  ctx.save();
  ctx.translate(0, CAT_HEADROOM);
  switch (frame) {
    case "sit0": sitting(ctx, { tail: 0 }); break;
    case "sit1": sitting(ctx, { tail: 1 }); break;
    case "purr": sitting(ctx, { tail: 1, closed: true }); break;
    case "walk0": walking(ctx, 0); break;
    case "walk1": walking(ctx, 1); break;
    case "sleep0": curled(ctx, 0, false); break;
    case "sleep1": curled(ctx, 1, false); break;
    case "loaf": curled(ctx, 0, true); break;
    case "stretch": stretching(ctx); break;
    case "play0": sitting(ctx, { tail: 0, paw: 1 }); break;
    case "play1": sitting(ctx, { tail: 1, paw: 2 }); break;
    case "groom0": sitting(ctx, { tail: 0, groom: 0 }); break;
    case "groom1": sitting(ctx, { tail: 1, groom: 1 }); break;
  }
  if (isCatAccessory(wearing)) {
    const [hx, hy] = HEAD[frame];
    accessory(ctx, wearing, hx, hy, frame === "sleep0" || frame === "sleep1");
  }
  ctx.restore();
}

/** Tiny effect sprites. */
export const FX_SIZE = { heart: 5, z: 5, yarn: 6 } as const;

export function paintHeart(ctx: Ctx) {
  for (const [x, y, w] of [[0, 0, 2], [3, 0, 2], [0, 1, 5], [1, 2, 3], [2, 3, 1]] as const) rect(ctx, C.rose, x, y, w, 1);
  rect(ctx, C.blossom, 1, 0, 1, 1);
}

export function paintZ(ctx: Ctx) {
  rect(ctx, C.cream, 0, 0, 5, 1);
  rect(ctx, C.cream, 3, 1, 1, 1);
  rect(ctx, C.cream, 2, 2, 1, 1);
  rect(ctx, C.cream, 1, 3, 1, 1);
  rect(ctx, C.cream, 0, 4, 5, 1);
}

export function paintYarn(ctx: Ctx) {
  rect(ctx, C.rose, 1, 0, 4, 6);
  rect(ctx, C.rose, 0, 1, 6, 4);
  rect(ctx, C.blossom, 1, 1, 1, 1);
  rect(ctx, C.petal, 2, 2, 3, 1);
  rect(ctx, C.blossom, 1, 3, 4, 1);
  rect(ctx, C.petal, 3, 4, 1, 1);
}
