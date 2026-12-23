/** Hush: the gardens. A garden is drawn from a seed, so both players get the same one without the server storing a map. */

export const GW = 21;
export const GH = 15;
export type GardenType = "meadow" | "fireflies" | "hedge" | "cave" | "rain" | "wind";

export const GARDENS: Record<GardenType, { name: string; hint: string }> = {
  meadow: { name: "The meadow", hint: "Open grass and a few bushes. Listen for the hum." },
  fireflies: { name: "Firefly meadow", hint: "Fireflies light the grass. You may see each other when you are close." },
  hedge: { name: "The hedge maze", hint: "Walls everywhere. The hum is muffled behind them. Trust the heartbeat." },
  cave: { name: "The glow cave", hint: "Winding rock. Sound is muffled and hard to place. Call to find the way." },
  rain: { name: "Night rain", hint: "Rain drowns the hum. Listen for the heartbeat and the call." },
  wind: { name: "Windy night", hint: "The hum comes and goes with the gusts. Be patient." },
};

export interface Garden {
  type: GardenType;
  /** true = bush, rock or hedge. Row by row, GW wide. */
  walls: boolean[];
  a: { x: number; y: number };
  b: { x: number; y: number };
}

/** A small, fast, repeatable random number generator. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const idx = (x: number, y: number) => y * GW + x;
const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Walking distance from one tile to every other (-1 if you cannot get there). */
export function bfs(walls: boolean[], from: { x: number; y: number }): Int16Array {
  const dist = new Int16Array(GW * GH).fill(-1);
  if (walls[idx(from.x, from.y)]) return dist;
  const q: number[] = [idx(from.x, from.y)];
  dist[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    const cx = c % GW, cy = (c / GW) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      const n = idx(nx, ny);
      if (walls[n] || dist[n] >= 0) continue;
      dist[n] = dist[c] + 1;
      q.push(n);
    }
  }
  return dist;
}

/** Which way is the first step from `from` towards `to` on the shortest walk? */
export function firstStep(walls: boolean[], from: { x: number; y: number }, to: { x: number; y: number }): { dx: number; dy: number } | null {
  const d = bfs(walls, to);
  let best: { dx: number; dy: number } | null = null;
  let bd = d[idx(from.x, from.y)];
  if (bd <= 0) return null;
  for (const [dx, dy] of DIRS) {
    const nx = from.x + dx, ny = from.y + dy;
    if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
    const v = d[idx(nx, ny)];
    if (v >= 0 && v < bd) { bd = v; best = { dx, dy }; }
  }
  return best;
}

/** Is there a clear line between two tiles, with no bush or wall in the way? */
export function clearLine(walls: boolean[], a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  for (let i = 1; i < n; i++) {
    const x = Math.round(a.x + ((b.x - a.x) * i) / n);
    const y = Math.round(a.y + ((b.y - a.y) * i) / n);
    if (walls[idx(x, y)]) return false;
  }
  return true;
}

function border(walls: boolean[]) {
  for (let x = 0; x < GW; x++) { walls[idx(x, 0)] = true; walls[idx(x, GH - 1)] = true; }
  for (let y = 0; y < GH; y++) { walls[idx(0, y)] = true; walls[idx(GW - 1, y)] = true; }
}

/** Keep only the biggest open area, so nobody is ever walled in. */
function keepLargest(walls: boolean[]): number[] {
  const seen = new Int16Array(GW * GH).fill(-1);
  let best: number[] = [];
  for (let i = 0; i < walls.length; i++) {
    if (walls[i] || seen[i] >= 0) continue;
    const comp: number[] = [i];
    seen[i] = i;
    for (let h = 0; h < comp.length; h++) {
      const c = comp[h];
      const cx = c % GW, cy = (c / GW) | 0;
      for (const [dx, dy] of DIRS) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        const n = idx(nx, ny);
        if (walls[n] || seen[n] >= 0) continue;
        seen[n] = i;
        comp.push(n);
      }
    }
    if (comp.length > best.length) best = comp;
  }
  const keep = new Set(best);
  for (let i = 0; i < walls.length; i++) if (!keep.has(i)) walls[i] = true;
  return best;
}

export function makeGarden(type: GardenType, seed: number): Garden {
  const r = rng(seed);
  const walls: boolean[] = new Array<boolean>(GW * GH).fill(false);
  if (type === "hedge") {
    walls.fill(true);
    // carve a maze on the odd tiles, then knock out a few walls so there are loops
    const stack: [number, number][] = [[1, 1]];
    walls[idx(1, 1)] = false;
    while (stack.length) {
      const [cx, cy] = stack[stack.length - 1];
      const opts = DIRS.map(([dx, dy]) => [cx + dx * 2, cy + dy * 2, dx, dy] as const).filter(([nx, ny]) => nx > 0 && ny > 0 && nx < GW - 1 && ny < GH - 1 && walls[idx(nx, ny)]);
      if (!opts.length) { stack.pop(); continue; }
      const [nx, ny, dx, dy] = opts[Math.floor(r() * opts.length)];
      walls[idx(cx + dx, cy + dy)] = false;
      walls[idx(nx, ny)] = false;
      stack.push([nx, ny]);
    }
    for (let k = 0; k < 9; k++) {
      const x = 1 + Math.floor(r() * (GW - 2)), y = 1 + Math.floor(r() * (GH - 2));
      if ((x % 2 === 0) !== (y % 2 === 0)) walls[idx(x, y)] = false;
    }
  } else if (type === "cave") {
    for (let i = 0; i < walls.length; i++) walls[i] = r() < 0.43;
    for (let pass = 0; pass < 4; pass++) {
      const next = walls.slice();
      for (let y = 1; y < GH - 1; y++) for (let x = 1; x < GW - 1; x++) {
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (walls[idx(x + dx, y + dy)]) n++;
        next[idx(x, y)] = n >= 5;
      }
      for (let i = 0; i < walls.length; i++) walls[i] = next[i];
    }
    border(walls);
  } else {
    for (let i = 0; i < walls.length; i++) walls[i] = r() < (type === "meadow" ? 0.1 : 0.12);
    border(walls);
  }
  border(walls);
  const open = keepLargest(walls);
  // you start far apart: one anywhere, the other among the farthest quarter of the garden
  const a = open[Math.floor(r() * open.length)];
  const ad = bfs(walls, { x: a % GW, y: (a / GW) | 0 });
  const far = open.slice().sort((p, q) => ad[q] - ad[p]).slice(0, Math.max(3, Math.floor(open.length / 4)));
  const b = far[Math.floor(r() * far.length)];
  return { type, walls, a: { x: a % GW, y: (a / GW) | 0 }, b: { x: b % GW, y: (b / GW) | 0 } };
}

/** How the hum is shaped: loud when close, muffled behind walls, drowned by rain, coming and going with the wind. */
export function humLevel(dist: number): number {
  if (dist < 0) return 0;
  return Math.exp(-dist / 9);
}
export function beatEvery(dist: number): number {
  if (dist < 0) return 1.8;
  return Math.max(0.35, Math.min(1.7, 0.35 + dist * 0.055));
}
