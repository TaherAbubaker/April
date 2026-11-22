/**
 * Procedural pixel avatars, recoloured from AvatarConfig. Frames are drawn facing right;
 * the scene flips them to face left. Standing frames are 14x22 with the feet on the bottom edge;
 * the seated frame is 18x18 with the hips on the bottom edge.
 */
import { C, rect, type Ctx } from "./palette";
import type { AvatarConfig } from "../types";

export type AvatarFrame = "idle0" | "idle1" | "walk0" | "walk1" | "sit" | "wave0" | "wave1" | "dance0" | "dance1";

export const AVATAR_FRAMES: readonly AvatarFrame[] = [
  "idle0", "idle1", "walk0", "walk1", "sit", "wave0", "wave1", "dance0", "dance1",
];

export const AVATAR_SIZE: Record<AvatarFrame, { width: number; height: number }> = {
  idle0: { width: 14, height: 22 },
  idle1: { width: 14, height: 22 },
  walk0: { width: 14, height: 22 },
  walk1: { width: 14, height: 22 },
  sit: { width: 18, height: 18 },
  wave0: { width: 14, height: 22 },
  wave1: { width: 14, height: 22 },
  dance0: { width: 14, height: 22 },
  dance1: { width: 14, height: 22 },
};

const EYE = "#2c2030";
const MOUTH = "#b8586a";

function head(ctx: Ctx, cfg: AvatarConfig, top: number, happy = false) {
  // hair behind the head (long style falls past the shoulders)
  if (cfg.hairStyle === "long") rect(ctx, cfg.hair, 2, top + 2, 10, 13);
  rect(ctx, cfg.skin, 3, top + 2, 8, 8);
  rect(ctx, cfg.hair, 3, top + 1, 8, 3);
  rect(ctx, cfg.hair, 2, top + 2, 1, 4);
  rect(ctx, cfg.hair, 11, top + 2, 1, 4);
  if (cfg.hairStyle === "long") {
    rect(ctx, cfg.hair, 3, top + 4, 2, 2);
    rect(ctx, cfg.hair, 9, top + 4, 2, 2);
  } else {
    rect(ctx, cfg.hair, 3, top + 4, 1, 1);
    rect(ctx, cfg.hair, 10, top + 4, 1, 1);
  }
  if (happy) {
    // closed, smiling eyes (^ ^) and a wider smile
    for (const x of [5, 9]) {
      rect(ctx, EYE, x, top + 6, 1, 1);
      rect(ctx, EYE, x - 1, top + 7, 1, 1);
      rect(ctx, EYE, x + 1, top + 7, 1, 1);
    }
    rect(ctx, MOUTH, 5, top + 8, 5, 1);
    rect(ctx, MOUTH, 6, top + 9, 3, 1);
  } else {
    rect(ctx, EYE, 5, top + 5, 1, 2);
    rect(ctx, EYE, 9, top + 5, 1, 2);
    rect(ctx, MOUTH, 6, top + 8, 3, 1);
  }
  rect(ctx, "rgba(240,163,181,0.75)", 4, top + 7, 1, 1);
  rect(ctx, "rgba(240,163,181,0.75)", 10, top + 7, 1, 1);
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
}

function standing(ctx: Ctx, cfg: AvatarConfig, p: Pose) {
  const t = p.bob; // upper-body offset (0 or -1)
  rect(ctx, C.pants, 4, 15, 6, 1); // hips, hides the gap when the torso bobs
  rect(ctx, C.pants, 4, 16, 3, 4 - p.legA);
  rect(ctx, C.shoe, 4, 20 - p.legA, 3, 2);
  rect(ctx, C.pants, 7, 16, 3, 4 - p.legB);
  rect(ctx, C.shoe, 7, 20 - p.legB, 3, 2);
  rect(ctx, cfg.shirt, 3, 10 + t, 8, 6);
  rect(ctx, "rgba(0,0,0,0.12)", 3, 15 + t, 8, 1);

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
  head(ctx, cfg, t, p.happy);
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
    case "sit": {
      // seated: torso upright, thighs straight out to the right, hips on the bottom edge
      const top = -2; // head sits a little higher in this smaller canvas
      if (cfg.hairStyle === "long") rect(ctx, cfg.hair, 2, 1, 10, 12);
      rect(ctx, cfg.shirt, 3, 8, 8, 6);
      rect(ctx, cfg.shirt, 1, 8, 2, 3);
      rect(ctx, cfg.skin, 1, 11, 2, 2);
      rect(ctx, C.pants, 3, 14, 12, 3);
      rect(ctx, C.pants, 13, 16, 3, 2);
      rect(ctx, C.shoe, 15, 15, 3, 3);
      head(ctx, cfg, top);
      break;
    }
  }
}
