/**
 * Pool physics. A fixed-step simulation that uses only + - * / and sqrt, so every phone that runs it from the same
 * start and the same shot gets the same result. The shooter runs it and sends the outcome; the partner replays it.
 */
export const W = 800;
export const H = 400;
export const R = 11;
export const POCKET_R = 23;
export const POCKETS: [number, number][] = [[0, 0], [W / 2, -4], [W, 0], [0, H], [W / 2, H + 4], [W, H]];
/** The cushion tips at each pocket mouth. A ball hugging the rail can catch one and rattle out. */
export const KNUCKLES: [number, number][] = [
  [30, 0], [0, 30], [W / 2 - 32, 0], [W / 2 + 32, 0], [W - 30, 0], [W, 30],
  [30, H], [0, H - 30], [W / 2 - 32, H], [W / 2 + 32, H], [W - 30, H], [W, H - 30],
];
export const MAX_SPEED = 1500;
export const DT = 1 / 240;
const DECEL = 70; // cloth friction, units per second per second, at a crawl
const DRAG = 0.06; // extra friction that grows with speed, so a fast ball sheds speed quickly and then glides
const BALL_E = 0.96;
const RAIL_E_SLOW = 0.84; // a soft hit keeps most of its speed off the cushion...
const RAIL_E_FAST = 0.62; // ...a hard one is swallowed by the rubber
const RAIL_GRIP = 0.985; // a cushion also scrubs a little speed off the along-rail part
const KNUCKLE_R = 4.5; // the rounded tips of the cushions on either side of a pocket mouth
const KNUCKLE_E = 0.55;
const DROP_SPEED = 720; // faster than this, a ball at a pocket's edge can still jump out
const STOP = 4;
const MAX_STEPS = 240 * 14;

export type Balls = Record<string, [number, number]>;
export interface Frame { t: number; balls: Balls }
export interface Hit { t: number; kind: "clack" | "rail" | "pocket" | "strike" | "orb" | "boom"; v: number; ball?: number }
export interface ShotResult {
  final: Balls;
  pocketed: number[];
  first: number; // first ball the cue ball touched, 0 if none
  frames: Frame[]; // about 60 a second, for the animation
  hits: Hit[];
  steps: number;
  /** April's mode: the bomb ball that went off (0 if none) and the orbs the white ball rolled over. */
  burst: number;
  got: number[];
}

/** April's mode tweaks for one shot. Every phone builds these from the same server state, so the replay matches. */
export interface SimOpts {
  ghost?: boolean; // the white ball passes through the first ball it meets
  magnet?: boolean; // every pocket tugs on rolling balls that pass near it
  bouncy?: boolean; // lively cushions: the rubber gives back almost everything
  pocketBonus?: number; // the pockets are a little wider (a hot streak)
  spin?: [number, number]; // [side, top(+)/back(-)] each from -1 to 1
  bomb?: number; // the ball with the fuse lit (0 = none)
  orbs?: { id: number; x: number; y: number }[];
}
export const ORB_R = 10;
export const BOMB_REACH = 140;

/** How much of its speed a ball keeps off a cushion: nearly all when it is soft, much less when it is hard. */
const railE = (vn: number): number => RAIL_E_SLOW - (RAIL_E_SLOW - RAIL_E_FAST) * Math.min(1, vn / 1200);

export const group = (n: number): "solid" | "stripe" | null => (n >= 1 && n <= 7 ? "solid" : n >= 9 && n <= 15 ? "stripe" : null);

/** Run one shot to the end. `balls` is not modified. */
export function simulate(start: Balls, vx: number, vy: number, opts: SimOpts = {}): ShotResult {
  const ids = Object.keys(start).map(Number).sort((a, b) => a - b);
  const n = ids.length;
  const px = new Array<number>(n), py = new Array<number>(n), qx = new Array<number>(n), qy = new Array<number>(n);
  const live = new Array<boolean>(n).fill(true);
  ids.forEach((id, i) => { px[i] = start[String(id)][0]; py[i] = start[String(id)][1]; qx[i] = 0; qy[i] = 0; });
  const cue = ids.indexOf(0);
  const sp = Math.sqrt(vx * vx + vy * vy);
  const k = sp > MAX_SPEED ? MAX_SPEED / sp : 1;
  if (cue >= 0) { qx[cue] = vx * k; qy[cue] = vy * k; }

  const frames: Frame[] = [];
  const hits: Hit[] = [];
  const pocketed: number[] = [];
  let first = 0;
  const PR = POCKET_R + (opts.pocketBonus ?? 0);
  const bombIx = opts.bomb ? ids.indexOf(opts.bomb) : -1;
  let burst = 0;
  const got: number[] = [];
  let ghostIx = -1; // the ball the white one is passing through
  let spinSide = opts.spin ? opts.spin[0] : 0;
  let spinTop = opts.spin ? opts.spin[1] : 0;
  let ballSeen = false; // side spin acts on the first cushion before any ball is touched
  const snap = (t: number) => {
    const b: Balls = {};
    for (let i = 0; i < n; i++) if (live[i]) b[String(ids[i])] = [px[i], py[i]];
    frames.push({ t, balls: b });
  };
  snap(0);
  hits.push({ t: 0, kind: "strike", v: Math.min(1, sp / MAX_SPEED) });

  let steps = 0;
  for (; steps < MAX_STEPS; steps++) {
    let moving = false;
    for (let i = 0; i < n; i++) {
      if (!live[i]) continue;
      const s2 = qx[i] * qx[i] + qy[i] * qy[i];
      if (s2 > 0) {
        const s = Math.sqrt(s2);
        const ns = s - (DECEL + DRAG * s) * DT;
        if (ns <= STOP) { qx[i] = 0; qy[i] = 0; } else { qx[i] = (qx[i] / s) * ns; qy[i] = (qy[i] / s) * ns; moving = true; }
      }
      px[i] += qx[i] * DT;
      py[i] += qy[i] * DT;
    }
    if (!moving && steps > 0) {
      let any = false;
      for (let i = 0; i < n; i++) if (live[i] && (qx[i] !== 0 || qy[i] !== 0)) any = true;
      if (!any) break;
    }
    if (opts.magnet) {
      for (let i = 0; i < n; i++) {
        if (!live[i] || (qx[i] === 0 && qy[i] === 0)) continue;
        for (const [cx, cy] of POCKETS) {
          const dx = cx - px[i], dy = cy - py[i];
          const d2m = dx * dx + dy * dy;
          if (d2m > 120 * 120 || d2m < 1) continue;
          const d = Math.sqrt(d2m);
          const pull = 420 * (1 - d / 120) * DT;
          qx[i] += (dx / d) * pull; qy[i] += (dy / d) * pull;
        }
      }
    }
    if (cue >= 0 && live[cue] && opts.orbs) {
      for (const o of opts.orbs) {
        if (got.includes(o.id)) continue;
        const dx = px[cue] - o.x, dy = py[cue] - o.y;
        if (dx * dx + dy * dy < (R + ORB_R) * (R + ORB_R)) { got.push(o.id); hits.push({ t: steps * DT, kind: "orb", v: 1, ball: o.id }); }
      }
    }
    // pockets first, so a ball at a mouth drops instead of bouncing off the rail
    for (let i = 0; i < n; i++) {
      if (!live[i]) continue;
      for (const [cx, cy] of POCKETS) {
        const dx = px[i] - cx, dy = py[i] - cy;
        const d2p = dx * dx + dy * dy;
        const sp2 = qx[i] * qx[i] + qy[i] * qy[i];
        // deep in the mouth it always drops; near the edge only if it is not flying
        if (d2p < PR * PR * 0.7 || (d2p < PR * PR && sp2 < DROP_SPEED * DROP_SPEED)) {
          live[i] = false;
          pocketed.push(ids[i]);
          hits.push({ t: steps * DT, kind: "pocket", v: 1, ball: ids[i] });
          break;
        }
      }
    }
    // rails: the rubber swallows more of a hard hit, and scrubs a little speed off the sliding part
    for (let i = 0; i < n; i++) {
      if (!live[i]) continue;
      let hit = 0;
      const e = (v: number) => (opts.bouncy ? 0.97 : railE(v));
      const grip = opts.bouncy ? 1 : RAIL_GRIP;
      const vx0 = qx[i], vy0 = qy[i];
      if (px[i] < R) { px[i] = R + (R - px[i]); if (qx[i] < 0) { hit = -qx[i]; qx[i] = -qx[i] * e(hit); qy[i] *= grip; } }
      else if (px[i] > W - R) { px[i] = W - R - (px[i] - (W - R)); if (qx[i] > 0) { hit = qx[i]; qx[i] = -qx[i] * e(hit); qy[i] *= grip; } }
      if (py[i] < R) { py[i] = R + (R - py[i]); if (qy[i] < 0) { hit = Math.max(hit, -qy[i]); qy[i] = -qy[i] * e(-qy[i]); qx[i] *= grip; } }
      else if (py[i] > H - R) { py[i] = H - R - (py[i] - (H - R)); if (qy[i] > 0) { hit = Math.max(hit, qy[i]); qy[i] = -qy[i] * e(qy[i]); qx[i] *= grip; } }
      if (hit > 30) {
        hits.push({ t: steps * DT, kind: "rail", v: Math.min(1, hit / 700) });
        if (i === cue && spinSide !== 0 && !ballSeen) {
          // side spin bites the first cushion: the ball skids sideways off it
          const s0 = Math.sqrt(vx0 * vx0 + vy0 * vy0) || 1;
          qx[i] += (-vy0 / s0) * spinSide * 0.16 * s0;
          qy[i] += (vx0 / s0) * spinSide * 0.16 * s0;
          spinSide = 0;
        }
      }
      // the cushion tips at the pocket mouths
      for (const [kx, ky] of KNUCKLES) {
        const dx = px[i] - kx, dy = py[i] - ky;
        const d2k = dx * dx + dy * dy;
        const reach = R + KNUCKLE_R;
        if (d2k >= reach * reach || d2k === 0) continue;
        const d = Math.sqrt(d2k);
        const nx = dx / d, ny = dy / d;
        px[i] = kx + nx * reach; py[i] = ky + ny * reach;
        const vn = qx[i] * nx + qy[i] * ny;
        if (vn < 0) {
          qx[i] -= (1 + KNUCKLE_E) * vn * nx; qy[i] -= (1 + KNUCKLE_E) * vn * ny;
          if (-vn > 30) hits.push({ t: steps * DT, kind: "rail", v: Math.min(1, -vn / 700) });
        }
      }
    }
    // balls against balls
    for (let i = 0; i < n; i++) {
      if (!live[i]) continue;
      for (let j = i + 1; j < n; j++) {
        if (!live[j]) continue;
        const dx = px[j] - px[i], dy = py[j] - py[i];
        const d2 = dx * dx + dy * dy;
        if (d2 >= 4 * R * R || d2 === 0) continue;
        const withCue = i === cue || j === cue;
        const other = i === cue ? j : i;
        if (withCue && other === ghostIx) continue;
        if (withCue && opts.ghost && ghostIx < 0 && first === 0) {
          ghostIx = other; first = ids[other]; ballSeen = true;
          continue;
        }
        const d = Math.sqrt(d2);
        const nx = dx / d, ny = dy / d;
        const push = (2 * R - d) / 2;
        px[i] -= nx * push; py[i] -= ny * push; px[j] += nx * push; py[j] += ny * push;
        const rv = (qx[i] - qx[j]) * nx + (qy[i] - qy[j]) * ny;
        if (rv > 0) {
          const cvx = cue >= 0 ? qx[cue] : 0, cvy = cue >= 0 ? qy[cue] : 0;
          const imp = (rv * (1 + BALL_E)) / 2;
          qx[i] -= imp * nx; qy[i] -= imp * ny; qx[j] += imp * nx; qy[j] += imp * ny;
          if (rv > 25) hits.push({ t: steps * DT, kind: "clack", v: Math.min(1, rv / 900) });
          if (first === 0 && withCue) first = ids[other];
          if (withCue) {
            ballSeen = true;
            if (spinTop !== 0) { qx[cue] += cvx * spinTop * 0.4; qy[cue] += cvy * spinTop * 0.4; spinTop = 0; } // follow or draw
          }
          if (bombIx >= 0 && burst === 0 && (i === bombIx || j === bombIx) && rv > 420) {
            burst = opts.bomb ?? 0;
            live[bombIx] = false;
            hits.push({ t: steps * DT, kind: "boom", v: 1, ball: burst });
            for (let m = 0; m < n; m++) {
              if (!live[m]) continue;
              const ex = px[m] - px[bombIx], ey = py[m] - py[bombIx];
              const e2 = ex * ex + ey * ey;
              if (e2 >= BOMB_REACH * BOMB_REACH || e2 < 1) continue;
              const ed = Math.sqrt(e2);
              const kick = 160 + 520 * (1 - ed / BOMB_REACH);
              qx[m] += (ex / ed) * kick; qy[m] += (ey / ed) * kick;
            }
          }
        }
      }
    }
    if (steps % 4 === 3) snap((steps + 1) * DT);
  }
  // a ball that never settled (or is parked on a pocket's lip) is simply stopped where it is
  for (let i = 0; i < n; i++) { qx[i] = 0; qy[i] = 0; }
  snap(steps * DT);
  const final: Balls = {};
  for (let i = 0; i < n; i++) if (live[i]) final[String(ids[i])] = [Math.round(px[i] * 10) / 10, Math.round(py[i] * 10) / 10];
  return { final, pocketed: pocketed.slice().sort((a, b) => a - b), first, frames, hits, steps, burst, got };
}

/** Where the cue ball would first touch something along a direction (for the aiming guide). */
export function aimGuide(balls: Balls, dirX: number, dirY: number): { x: number; y: number; ball: number | null; tx: number; ty: number } {
  const c = balls["0"];
  const len = Math.sqrt(dirX * dirX + dirY * dirY) || 1;
  const ux = dirX / len, uy = dirY / len;
  let best = 1e9;
  let ball: number | null = null;
  for (const id of Object.keys(balls)) {
    if (id === "0") continue;
    const ox = balls[id][0] - c[0], oy = balls[id][1] - c[1];
    const along = ox * ux + oy * uy;
    if (along <= 0) continue;
    const perp2 = ox * ox + oy * oy - along * along;
    if (perp2 > 4 * R * R) continue;
    const t = along - Math.sqrt(4 * R * R - perp2);
    if (t < best) { best = t; ball = Number(id); }
  }
  // the rails, if nothing is in the way
  let rail = 1e9;
  if (ux > 0) rail = Math.min(rail, (W - R - c[0]) / ux); else if (ux < 0) rail = Math.min(rail, (R - c[0]) / ux);
  if (uy > 0) rail = Math.min(rail, (H - R - c[1]) / uy); else if (uy < 0) rail = Math.min(rail, (R - c[1]) / uy);
  const t = Math.min(best, rail);
  const x = c[0] + ux * t, y = c[1] + uy * t;
  let tx = 0, ty = 0;
  if (ball !== null && best <= rail) { const dx = balls[String(ball)][0] - x, dy = balls[String(ball)][1] - y; const l = Math.sqrt(dx * dx + dy * dy) || 1; tx = dx / l; ty = dy / l; }
  return { x, y, ball: best <= rail ? ball : null, tx, ty };
}

/** A legal spot for the cue ball when it is in hand: inside the cloth and clear of every other ball. */
export function cueSpotOk(balls: Balls, x: number, y: number): boolean {
  if (x < R || x > W - R || y < R || y > H - R) return false;
  for (const id of Object.keys(balls)) {
    if (id === "0") continue;
    const dx = balls[id][0] - x, dy = balls[id][1] - y;
    if (dx * dx + dy * dy < 4.2 * R * R) return false;
  }
  return true;
}
