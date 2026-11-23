/**
 * How the room grows with its level. None of this is chosen from a menu: the fern slowly becomes a
 * tree and the sofa gets cosier as the room levels up, so coming back is its own reward.
 */

/** Room level at which each fern stage begins: sprout, fern, big fern, small tree, tree. */
export const FERN_STAGE_LEVELS = [1, 3, 5, 7, 10] as const;
/** Room level at which each sofa look begins: plain, a throw blanket, the full cosy set. */
export const SOFA_TIER_LEVELS = [1, 3, 6] as const;

function stageFor(levels: readonly number[], level: number): number {
  let stage = 0;
  levels.forEach((min, i) => {
    if (level >= min) stage = i;
  });
  return stage;
}

export const fernStage = (level: number) => stageFor(FERN_STAGE_LEVELS, level);
export const sofaTier = (level: number) => stageFor(SOFA_TIER_LEVELS, level);
