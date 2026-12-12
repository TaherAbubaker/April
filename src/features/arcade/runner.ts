/**
 * Runner: a deterministic endless course and its physics. The same seed always gives the same course, so two phones
 * running side by side race on identical ground. No Math.random, no clock: callers pass the time step.
 */

export const LANES = 3;
export const ROW_M = 10; // metres between rows
export const LIMIT_S = 75;
export const START_HEARTS = 3;

export type Obstacle = 0 | 1 | 2 | 3; // none, barrier (jump over), bar (slide under), wall (change lane)
export interface Row {
  obs: [Obstacle, Obstacle, Obstacle];
  coins: [boolean, boolean, boolean];
}

/** A small, fast, deterministic hash to a float in [0,1). */
export function rand(seed: number, a: number, b = 0): number {
  let h = (Math.imul(seed | 0, 374761393) + Math.imul(a | 0, 668265263) + Math.imul(b | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Row r (1-based) of the course for a seed. The first rows are gentle; there is always a way through. */
export function rowAt(seed: number, r: number): Row {
  const none: Row = { obs: [0, 0, 0], coins: [false, false, false] };
  if (r < 3) return none;
  const hard = Math.min(0.9, 0.35 + r * 0.012);
  const roll = rand(seed, r, 1);
  const coinLane = Math.floor(rand(seed, r, 2) * LANES);
  const row: Row = { obs: [0, 0, 0], coins: [false, false, false] };
  if (roll < 1 - hard) {
    // a breather with a line of coins
    row.coins[coinLane] = true;
    return row;
  }
  const kind = rand(seed, r, 3);
  if (kind < 0.3) {
    // a low barrier across every lane: jump
    row.obs = [1, 1, 1];
  } else if (kind < 0.5) {
    // an overhead bar across every lane: slide
    row.obs = [2, 2, 2];
  } else {
    // walls and barriers in two lanes, one lane left clear
    const free = Math.floor(rand(seed, r, 4) * LANES);
    for (let l = 0; l < LANES; l++) if (l !== free) row.obs[l] = rand(seed, r, 5 + l) < 0.5 ? 3 : rand(seed, r, 9 + l) < 0.5 ? 1 : 2;
    row.coins[free] = rand(seed, r, 12) < 0.7;
  }
  // coins over a free lane after a full-width obstacle, as a reward for the jump or slide
  if (kind < 0.5 && rand(seed, r, 13) < 0.6) row.coins[coinLane] = true;
  return row;
}

export interface RunState {
  dist: number; // metres
  time: number; // seconds
  lane: number; // 0..2 (target lane)
  laneX: number; // smoothed lane position for drawing
  jump: number; // 0 when on the ground, else seconds since take-off
  slide: number; // 0 when not sliding, else seconds left
  hearts: number;
  hurt: number; // seconds of invulnerability left
  coins: number;
  over: boolean;
  /** Events from the last step, for sound and shake. */
  events: ("coin" | "hit" | "jump" | "slide" | "lane")[];
  nextRow: number;
}

export const newRun = (): RunState => ({ dist: 0, time: 0, lane: 1, laneX: 1, jump: 0, slide: 0, hearts: START_HEARTS, hurt: 0, coins: 0, over: false, events: [], nextRow: 1 });

export const JUMP_S = 0.62;
export const SLIDE_S = 0.6;
export const speedAt = (t: number) => 9 + Math.min(8, t * 0.12);
export const score = (dist: number, coins: number) => Math.floor(dist) + coins * 10;
/** Height of a jump 0..1 (a parabola). */
export const jumpHeight = (j: number) => (j > 0 ? Math.max(0, 4 * (j / JUMP_S) * (1 - j / JUMP_S)) : 0);

export type Input = "left" | "right" | "jump" | "slide";

export function press(s: RunState, i: Input) {
  if (s.over) return;
  if (i === "left" && s.lane > 0) { s.lane -= 1; s.events.push("lane"); }
  if (i === "right" && s.lane < LANES - 1) { s.lane += 1; s.events.push("lane"); }
  if (i === "jump" && s.jump === 0) { s.jump = 0.0001; s.slide = 0; s.events.push("jump"); }
  if (i === "slide") { s.slide = SLIDE_S; if (s.jump > 0) s.jump = Math.max(s.jump, JUMP_S * 0.6); s.events.push("slide"); }
}

/** Advance the run by dt seconds. Rows are tested as the runner passes them, so a long frame cannot skip one. */
export function step(s: RunState, seed: number, dt: number) {
  s.events = s.events.filter((e) => e === "jump" || e === "slide" || e === "lane");
  if (s.over) return;
  const v = speedAt(s.time);
  s.time += dt;
  const before = s.dist;
  s.dist += v * dt;
  s.laneX += (s.lane - s.laneX) * Math.min(1, dt * 16);
  if (s.jump > 0) { s.jump += dt; if (s.jump >= JUMP_S) s.jump = 0; }
  if (s.slide > 0) s.slide = Math.max(0, s.slide - dt);
  if (s.hurt > 0) s.hurt = Math.max(0, s.hurt - dt);
  while (s.nextRow * ROW_M <= s.dist && s.nextRow * ROW_M > before - 1e-9) {
    const row = rowAt(seed, s.nextRow);
    const l = s.lane;
    if (row.coins[l]) { s.coins += 1; s.events.push("coin"); }
    const o = row.obs[l];
    if (o && s.hurt === 0) {
      const high = jumpHeight(s.jump) > 0.35;
      const safe = (o === 1 && high) || (o === 2 && s.slide > 0);
      if (!safe) { s.hearts -= 1; s.hurt = 1.3; s.events.push("hit"); }
    }
    s.nextRow += 1;
  }
  if (s.hearts <= 0 || s.time >= LIMIT_S) s.over = true;
}
