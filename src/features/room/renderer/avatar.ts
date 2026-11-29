/**
 * Procedural pixel avatars, recoloured from AvatarConfig. Frames are drawn facing right;
 * the scene flips them to face left. Standing frames are 14x22 with the feet on the bottom edge;
 * the seated frame is 18x18 with the hips on the bottom edge.
 */
import { C, rect, type Ctx } from "./palette";
import type { AvatarConfig } from "../types";

export type AvatarFrame = "idle0" | "idle1" | "walk0" | "walk1" | "sit" | "sitTalk" | "sleep" | "wave0" | "wave1" | "dance0" | "dance1";

export const AVATAR_FRAMES: readonly AvatarFrame[] = [
  "idle0", "idle1", "walk0", "walk1", "sit", "sitTalk", "sleep", "wave0", "wave1", "dance0", "dance1",
];

export const AVATAR_SIZE: Record<AvatarFrame, { width: number; height: number }> = {
  idle0: { width: 14, height: 22 },
  idle1: { width: 14, height: 22 },
  walk0: { width: 14, height: 22 },
  walk1: { width: 14, height: 22 },
  sit: { width: 18, height: 20 },
  sitTalk: { width: 18, height: 20 },
  sleep: { width: 18, height: 20 },
  wave0: { width: 14, height: 22 },
  wave1: { width: 14, height: 22 },
  dance0: { width: 14, height: 22 },
  dance1: { width: 14, height: 22 },
};

const EYE = "#2c2030";
const MOUTH = "#b8586a";

const BEARD_SHADE = "rgba(0,0,0,0.2)";

/** Hair darker than the head colour, used for beards and mustaches. */
function beardColor(cfg: AvatarConfig): string {
  return cfg.hair;
}

function hairBack(ctx: Ctx, cfg: AvatarConfig, top: number) {
  if (cfg.hairStyle === "long" || cfg.hairStyle === "curlyLong") {
    rect(ctx, cfg.hair, 2, top + 2, 10, 13);
    if (cfg.hairStyle === "curlyLong") {
      // curls along both sides, falling past the shoulders
      for (const y of [top + 6, top + 8, top + 10, top + 12]) {
        rect(ctx, cfg.hair, 1, y, 1, 2);
        rect(ctx, cfg.hair, 12, y + 1, 1, 2);
      }
      rect(ctx, cfg.hair, 2, top + 15, 2, 1);
      rect(ctx, cfg.hair, 10, top + 15, 2, 1);
    }
  }
}

function hairFront(ctx: Ctx, cfg: AvatarConfig, top: number) {
  if (cfg.accessory === "beanie") {
    rect(ctx, "#c9587a", 2, top, 10, 3);
    rect(ctx, "#e48aa4", 2, top + 3, 10, 1);
    rect(ctx, "#f3ead9", 6, top - 1, 2, 1);
    return;
  }
  rect(ctx, cfg.hair, 3, top + 1, 8, 3);
  rect(ctx, cfg.hair, 2, top + 2, 1, 4);
  rect(ctx, cfg.hair, 11, top + 2, 1, 4);
  const curly = cfg.hairStyle === "curly" || cfg.hairStyle === "curlyLong";
  if (curly) {
    // bumpy tufts on top and puffs at the temples
    for (const x of [3, 5, 7, 9]) rect(ctx, cfg.hair, x, top, 2, 1);
    rect(ctx, cfg.hair, 2, top + 1, 1, 1);
    rect(ctx, cfg.hair, 11, top + 1, 1, 1);
    rect(ctx, cfg.hair, 1, top + 3, 1, 3);
    rect(ctx, cfg.hair, 12, top + 3, 1, 3);
    rect(ctx, "rgba(255,255,255,0.14)", 4, top + 1, 1, 1);
    rect(ctx, "rgba(255,255,255,0.14)", 8, top + 1, 1, 1);
  }
  if (cfg.hairStyle === "long" || cfg.hairStyle === "curlyLong") {
    rect(ctx, cfg.hair, 3, top + 4, 2, 2);
    rect(ctx, cfg.hair, 9, top + 4, 2, 2);
  } else {
    rect(ctx, cfg.hair, 3, top + 4, 1, 1);
    rect(ctx, cfg.hair, 10, top + 4, 1, 1);
  }
  if (cfg.accessory === "crown") {
    const cols = ["#f0a3b5", "#ffffff", "#f5c46b", "#f0a3b5", "#ffffff"];
    [3, 5, 7, 9, 10].forEach((x, i) => rect(ctx, cols[i], x, top + 1, 1, 1));
    rect(ctx, "#86b37a", 4, top + 1, 1, 1);
    rect(ctx, "#86b37a", 8, top + 1, 1, 1);
  }
}

interface FaceOpts {
  happy?: boolean;
  talk?: boolean;
  sleep?: boolean;
  skipBack?: boolean;
}

function head(ctx: Ctx, cfg: AvatarConfig, top: number, opts: FaceOpts = {}) {
  if (!opts.skipBack) hairBack(ctx, cfg, top);
  rect(ctx, cfg.skin, 3, top + 2, 8, 8);
  hairFront(ctx, cfg, top);

  const shaded = cfg.beard !== "none" || cfg.mustache;
  const bc = beardColor(cfg);
  if (opts.sleep) {
    rect(ctx, EYE, 4, top + 6, 2, 1);
    rect(ctx, EYE, 8, top + 6, 2, 1);
  } else if (opts.happy) {
    // closed, smiling eyes (^ ^)
    for (const x of [5, 9]) {
      rect(ctx, EYE, x, top + 6, 1, 1);
      rect(ctx, EYE, x - 1, top + 7, 1, 1);
      rect(ctx, EYE, x + 1, top + 7, 1, 1);
    }
  } else {
    rect(ctx, EYE, 5, top + 5, 1, 2);
    rect(ctx, EYE, 9, top + 5, 1, 2);
  }

  // facial hair sits under the mouth so the smile stays readable
  if (cfg.beard === "stubble") rect(ctx, BEARD_SHADE, 3, top + 7, 8, 3);
  if (cfg.beard === "full") {
    rect(ctx, bc, 3, top + 7, 1, 3);
    rect(ctx, bc, 10, top + 7, 1, 3);
    rect(ctx, bc, 4, top + 9, 6, 2);
    rect(ctx, bc, 4, top + 8, 1, 1);
    rect(ctx, bc, 9, top + 8, 1, 1);
  }
  if (cfg.mustache) rect(ctx, bc, 5, top + 7, 5, 1);

  // mouth
  if (opts.talk) {
    rect(ctx, shaded ? "#6b2c3a" : MOUTH, 6, top + 8, 3, 1);
    rect(ctx, "#6b2c3a", 7, top + 9, 1, 1);
  } else if (opts.happy) {
    rect(ctx, MOUTH, 5, top + 8, 5, 1);
    if (cfg.beard !== "full") rect(ctx, MOUTH, 6, top + 9, 3, 1);
  } else if (opts.sleep) {
    rect(ctx, MOUTH, 7, top + 8, 1, 1);
  } else {
    rect(ctx, MOUTH, 6, top + 8, 3, 1);
  }
  if (!shaded) {
    rect(ctx, "rgba(240,163,181,0.75)", 4, top + 7, 1, 1);
    rect(ctx, "rgba(240,163,181,0.75)", 10, top + 7, 1, 1);
  }

  // eyewear
  if (cfg.accessory === "glasses") {
    const f = "#4a4a6a";
    for (const x0 of [4, 8]) {
      rect(ctx, f, x0, top + 4, 3, 1);
      rect(ctx, f, x0, top + 7, 3, 1);
      rect(ctx, f, x0, top + 5, 1, 2);
      rect(ctx, f, x0 + 2, top + 5, 1, 2);
    }
    rect(ctx, f, 7, top + 5, 1, 1);
  } else if (cfg.accessory === "shades") {
    rect(ctx, "#241b36", 4, top + 5, 3, 2);
    rect(ctx, "#241b36", 8, top + 5, 3, 2);
    rect(ctx, "#241b36", 7, top + 5, 1, 1);
    rect(ctx, "rgba(255,255,255,0.35)", 4, top + 5, 1, 1);
    rect(ctx, "rgba(255,255,255,0.35)", 8, top + 5, 1, 1);
  }
}

/** Torso decoration for the chosen outfit. (x0, y) is the torso's top-left; the torso is 8 wide and 6 tall. */
function outfit(ctx: Ctx, cfg: AvatarConfig, y: number) {
  const x0 = 3;
  switch (cfg.outfit) {
    case "stripes":
      for (const dy of [1, 3, 5]) rect(ctx, "rgba(255,255,255,0.24)", x0, y + dy, 8, 1);
      break;
    case "cardigan":
      rect(ctx, "#f3ead9", x0 + 3, y, 2, 6); // inner top
      rect(ctx, "rgba(0,0,0,0.22)", x0 + 2, y, 1, 6);
      rect(ctx, "rgba(0,0,0,0.22)", x0 + 5, y, 1, 6);
      rect(ctx, "#4a3a2a", x0 + 2, y + 2, 1, 1);
      rect(ctx, "#4a3a2a", x0 + 2, y + 4, 1, 1);
      break;
    case "hoodie":
      rect(ctx, cfg.shirt, x0 + 1, y - 1, 6, 1);
      rect(ctx, "rgba(0,0,0,0.18)", x0 + 1, y - 1, 6, 1);
      rect(ctx, "#f3ead9", x0 + 3, y + 1, 1, 2);
      rect(ctx, "#f3ead9", x0 + 4, y + 1, 1, 2);
      rect(ctx, "rgba(0,0,0,0.18)", x0 + 1, y + 4, 6, 2);
      break;
    case "pajamas":
      for (const [dx, dy] of [[1, 1], [4, 2], [6, 4], [2, 4]]) rect(ctx, "#fff3dc", x0 + dx, y + dy, 1, 1);
      rect(ctx, "#fff3dc", x0 + 3, y, 2, 1);
      break;
    case "dressy":
      rect(ctx, "#f3ead9", x0 + 2, y, 4, 2);
      rect(ctx, cfg.shirt, x0 + 3, y, 2, 1);
      rect(ctx, "#c9587a", x0 + 3, y + 1, 2, 4);
      rect(ctx, "rgba(0,0,0,0.2)", x0 + 3, y + 4, 2, 1);
      break;
    case "knit":
      for (const dy of [1, 3, 5]) {
        for (let dx = 0; dx < 8; dx += 2) rect(ctx, "rgba(255,255,255,0.3)", x0 + dx + (dy === 3 ? 1 : 0), y + dy, 1, 1);
      }
      rect(ctx, "rgba(255,255,255,0.3)", x0, y, 8, 1);
      break;
    default:
      break;
  }
  if (cfg.accessory === "flower") {
    rect(ctx, "#e9c46a", 5, y - 1, 1, 1);
    rect(ctx, "#e9c46a", 8, y - 1, 1, 1);
    rect(ctx, "#e9c46a", 6, y, 1, 1);
    rect(ctx, "#e9c46a", 7, y, 1, 1);
    rect(ctx, "#f0a3b5", 6, y + 1, 2, 1);
    rect(ctx, "#f0a3b5", 5, y + 2, 1, 1);
    rect(ctx, "#f0a3b5", 8, y + 2, 1, 1);
    rect(ctx, "#fff3dc", 6, y + 2, 2, 1);
    rect(ctx, "#f0a3b5", 6, y + 3, 2, 1);
  }
  if (cfg.accessory === "scarf") {
    rect(ctx, "#c9587a", x0, y - 1, 8, 2);
    rect(ctx, "#e48aa4", x0, y, 8, 1);
    rect(ctx, "#c9587a", x0 + 1, y + 1, 2, 3);
  }
}

interface Pose {
  bob: number;
  armSwing: number;
  legA: number;
  legB: number;
  /** Raised arms. `lean` shifts the hand sideways for waving. */
  left?: boolean;
  right?: boolean;
  lean?: number;
  happy?: boolean;
  talk?: boolean;
}

function standing(ctx: Ctx, cfg: AvatarConfig, p: Pose) {
  const t = p.bob; // upper-body offset (0 or -1)
  hairBack(ctx, cfg, t); // long hair hangs behind the body, like real hair
  rect(ctx, C.pants, 4, 15, 6, 1); // hips, hides the gap when the torso bobs
  rect(ctx, C.pants, 4, 16, 3, 4 - p.legA);
  rect(ctx, C.shoe, 4, 20 - p.legA, 3, 2);
  rect(ctx, C.pants, 7, 16, 3, 4 - p.legB);
  rect(ctx, C.shoe, 7, 20 - p.legB, 3, 2);
  rect(ctx, cfg.shirt, 3, 10 + t, 8, 6);
  rect(ctx, "rgba(0,0,0,0.12)", 3, 15 + t, 8, 1);
  outfit(ctx, cfg, 10 + t);

  // left arm
  if (p.left) {
    rect(ctx, cfg.shirt, 1, 7 + t, 2, 4);
    rect(ctx, cfg.skin, 0 + (p.lean ?? 0), 5 + t, 2, 2);
  } else {
    rect(ctx, cfg.shirt, 1 + p.armSwing, 10 + t, 2, 3);
    rect(ctx, cfg.skin, 1 + p.armSwing, 13 + t, 2, 2);
  }
  // right arm
  if (p.right) {
    rect(ctx, cfg.shirt, 11, 7 + t, 2, 4);
    rect(ctx, cfg.skin, 12 + (p.lean ?? 0), 5 + t, 2, 2);
  } else {
    rect(ctx, cfg.shirt, 11 - p.armSwing, 10 + t, 2, 3);
    rect(ctx, cfg.skin, 11 - p.armSwing, 13 + t, 2, 2);
  }
  head(ctx, cfg, t, { happy: p.happy, talk: p.talk, skipBack: true });
}

export function paintAvatar(ctx: Ctx, cfg: AvatarConfig, frame: AvatarFrame): void {
  switch (frame) {
    case "idle0":
      standing(ctx, cfg, { bob: 0, armSwing: 0, legA: 0, legB: 0 });
      break;
    case "idle1":
      standing(ctx, cfg, { bob: -1, armSwing: 0, legA: 0, legB: 0 });
      break;
    case "walk0":
      standing(ctx, cfg, { bob: 0, armSwing: 1, legA: 2, legB: 0 });
      break;
    case "walk1":
      standing(ctx, cfg, { bob: 0, armSwing: -1, legA: 0, legB: 2 });
      break;
    case "wave0":
      standing(ctx, cfg, { bob: 0, armSwing: 0, legA: 0, legB: 0, right: true, lean: 0, happy: true });
      break;
    case "wave1":
      standing(ctx, cfg, { bob: 0, armSwing: 0, legA: 0, legB: 0, right: true, lean: 1, happy: true });
      break;
    case "dance0":
      standing(ctx, cfg, { bob: -1, armSwing: 0, legA: 2, legB: 0, left: true, happy: true });
      break;
    case "dance1":
      standing(ctx, cfg, { bob: 0, armSwing: 0, legA: 0, legB: 2, right: true, happy: true });
      break;
    case "sit":
    case "sitTalk":
    case "sleep": {
      // seated: torso upright, thighs straight out to the right, hips on the bottom edge
      ctx.save();
      ctx.translate(0, 2); // headroom for curls and hats
      const top = frame === "sleep" ? -1 : -2;
      const lean = frame === "sleep" ? 1 : 0;
      hairBack(ctx, cfg, top);
      rect(ctx, cfg.shirt, 3, 8, 8, 6);
      outfit(ctx, cfg, 8);
      rect(ctx, cfg.shirt, 1, 8, 2, 3);
      rect(ctx, cfg.skin, 1, 11, 2, 2);
      rect(ctx, C.pants, 3, 14, 12, 3);
      rect(ctx, C.pants, 13, 16, 3, 2);
      rect(ctx, C.shoe, 15, 15, 3, 3);
      ctx.translate(lean, 0);
      head(ctx, cfg, top, { talk: frame === "sitTalk", sleep: frame === "sleep", skipBack: true });
      ctx.restore();
      break;
    }
  }
}

/** Pieces for close-up scenes (the Chat sofa): hair that falls behind the shoulders, and the face itself. 14 x 18 px. */
export const PORTRAIT_SIZE = { width: 14, height: 18 };

export type PortraitMood = "open" | "happy" | "talk" | "sleep";

export function paintPortraitBack(ctx: Ctx, cfg: AvatarConfig): void {
  hairBack(ctx, cfg, 0);
}

export function paintPortraitFace(ctx: Ctx, cfg: AvatarConfig, mood: PortraitMood): void {
  head(ctx, cfg, 0, { happy: mood === "happy", talk: mood === "talk", sleep: mood === "sleep", skipBack: true });
}
