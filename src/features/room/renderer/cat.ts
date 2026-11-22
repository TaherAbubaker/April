/**
 * Lucky the cat: procedural pixel frames in the same style and palette as the avatars and furniture.
 * Drawn facing right on a 16x14 canvas with the paws on the bottom edge; the scene flips them.
 * Swap any painter for hand-drawn art later without touching the scene.
 */
import { C, rect, type Ctx } from "./palette";

export type CatFrame =
  | "sit0" | "sit1" | "purr" | "walk0" | "walk1" | "sleep0" | "sleep1" | "loaf" | "stretch" | "play0" | "play1";

export const CAT_FRAMES: readonly CatFrame[] = [
  "sit0", "sit1", "purr", "walk0", "walk1", "sleep0", "sleep1", "loaf", "stretch", "play0", "play1",
];
export const CAT_SIZE = { width: 16, height: 14 } as const;

const FUR = "#e8a25c";
const STRIPE = "#c47a3a";
const BELLY = C.cream;
const EAR = C.blossom;
const EYE = "#2c2030";
const NOSE = C.rose;

function face(ctx: Ctx, x: number, y: number, opts: { closed?: boolean } = {}) {
  // x,y = top-left of the head block (6 wide). Ears, eye, muzzle, nose.
  rect(ctx, FUR, x, y, 6, 5);
  rect(ctx, FUR, x, y - 1, 2, 1);
  rect(ctx, FUR, x + 4, y - 1, 2, 1);
  rect(ctx, EAR, x + 1, y - 1, 1, 1);
  rect(ctx, EAR, x + 5, y - 1, 1, 1);
  rect(ctx, BELLY, x + 4, y + 3, 2, 2);
  if (opts.closed) rect(ctx, EYE, x + 2, y + 2, 2, 1);
  else rect(ctx, EYE, x + 3, y + 1, 1, 2);
  rect(ctx, NOSE, x + 5, y + 2, 1, 1);
  rect(ctx, STRIPE, x + 1, y, 1, 1);
}

function sitting(ctx: Ctx, opts: { tail?: 0 | 1; closed?: boolean; paw?: 0 | 1 | 2 } = {}) {
  const tail = opts.tail ?? 0;
  // tail
  rect(ctx, FUR, 1, 9, 2, 4);
  if (tail === 0) rect(ctx, FUR, 0, 10, 1, 3);
  else rect(ctx, FUR, 0, 8, 2, 2);
  rect(ctx, STRIPE, 1, 11, 2, 1);
  // haunch + back
  rect(ctx, FUR, 2, 8, 7, 5);
  rect(ctx, STRIPE, 3, 8, 1, 2);
  rect(ctx, STRIPE, 6, 8, 1, 2);
  rect(ctx, FUR, 6, 4, 4, 9);
  rect(ctx, STRIPE, 6, 6, 1, 2);
  // head
  face(ctx, 8, 1, { closed: opts.closed });
  // front legs and paws
  rect(ctx, BELLY, 9, 10, 2, 3);
  rect(ctx, BELLY, 3, 12, 3, 1);
  rect(ctx, BELLY, 9, 12, 3, 1);
  if (opts.paw) {
    // one front paw lifted to bat at something
    rect(ctx, BELLY, 9, 10, 2, 3);
    rect(ctx, FUR, 11, opts.paw === 1 ? 6 : 8, 1, 3);
    rect(ctx, BELLY, 11, opts.paw === 1 ? 5 : 7, 2, 2);
  }
}

function walking(ctx: Ctx, step: 0 | 1) {
  rect(ctx, FUR, 2, 5, 9, 5);
  rect(ctx, STRIPE, 4, 5, 1, 2);
  rect(ctx, STRIPE, 7, 5, 1, 2);
  rect(ctx, BELLY, 3, 9, 7, 1);
  // tail up
  rect(ctx, FUR, 1, 3, 1, 5);
  rect(ctx, FUR, 0, 2, 2, 1);
  rect(ctx, STRIPE, 1, 4, 1, 1);
  face(ctx, 10, 3);
  const long = (x: number) => { rect(ctx, FUR, x, 10, 2, 3); rect(ctx, BELLY, x, 13, 2, 1); };
  const short = (x: number) => { rect(ctx, FUR, x, 10, 2, 2); rect(ctx, BELLY, x, 12, 2, 1); };
  if (step === 0) { long(3); short(5); short(9); long(11); }
  else { short(3); long(5); long(9); short(11); }
}

function curled(ctx: Ctx, breathe: 0 | 1, headUp: boolean) {
  const top = breathe ? 6 : 7;
  rect(ctx, FUR, 2, top, 12, 13 - top);
  rect(ctx, FUR, 3, top - 1, 10, 1);
  rect(ctx, STRIPE, 4, top, 1, 2);
  rect(ctx, STRIPE, 7, top, 1, 2);
  rect(ctx, STRIPE, 10, top, 1, 2);
  rect(ctx, BELLY, 3, 12, 10, 1);
  rect(ctx, STRIPE, 2, 11, 3, 1); // tail wrapped around the front
  if (headUp) {
    face(ctx, 9, 3);
  } else {
    // head tucked in, eyes closed
    rect(ctx, FUR, 10, 8, 5, 4);
    rect(ctx, FUR, 10, 7, 1, 1);
    rect(ctx, FUR, 14, 7, 1, 1);
    rect(ctx, EAR, 14, 7, 1, 1);
    rect(ctx, EYE, 12, 10, 2, 1);
    rect(ctx, NOSE, 14, 10, 1, 1);
  }
}

function stretching(ctx: Ctx) {
  // rear up, front paws reaching forward, chest low
  rect(ctx, FUR, 0, 2, 2, 4);
  rect(ctx, STRIPE, 0, 3, 2, 1);
  rect(ctx, FUR, 2, 4, 4, 8);
  rect(ctx, STRIPE, 3, 5, 1, 2);
  rect(ctx, FUR, 5, 6, 5, 4);
  rect(ctx, FUR, 9, 8, 3, 4);
  rect(ctx, BELLY, 3, 12, 3, 1);
  rect(ctx, BELLY, 9, 12, 7, 1);
  rect(ctx, FUR, 9, 11, 6, 1);
  face(ctx, 10, 7, { closed: true });
}

export function paintCat(ctx: Ctx, frame: CatFrame): void {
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
  }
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
