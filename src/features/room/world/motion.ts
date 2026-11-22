import type { Actor, VisibleActivity } from "./types.ts";

/** Whether the actor is mid-walk at server time `now`. */
export function isWalking(a: Actor, now: number): boolean {
  return a.walkMs > 0 && now < a.walkStartedAt + a.walkMs;
}

/** Where the actor is at server time `now`. Every client computes the same answer. */
export function positionAt(a: Actor, now: number): { x: number; y: number } {
  if (a.walkMs <= 0) return { x: a.x, y: a.y };
  const f = Math.min(1, Math.max(0, (now - a.walkStartedAt) / a.walkMs));
  return { x: a.fromX + (a.x - a.fromX) * f, y: a.fromY + (a.y - a.fromY) * f };
}

/**
 * What the actor is doing right now. Timed activities (a wave, a nap) fall back to idle once their
 * end time has passed, with no further messages needed.
 */
export function visibleActivity(a: Actor, now: number): VisibleActivity {
  if (isWalking(a, now)) return "walk";
  if (a.activityUntil !== null && now >= a.activityUntil) return "idle";
  return a.activity as VisibleActivity;
}

/** Facing: the direction of travel while walking, the stored resting direction otherwise. */
export function facingLeft(a: Actor, now: number): boolean {
  if (isWalking(a, now) && Math.abs(a.x - a.fromX) > 1) return a.x < a.fromX;
  return a.faceLeft;
}

export function distance(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}
