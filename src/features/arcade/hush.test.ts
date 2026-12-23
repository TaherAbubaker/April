import test from "node:test";
import assert from "node:assert/strict";
import { GARDENS, GH, GW, bfs, beatEvery, clearLine, firstStep, humLevel, idx, makeGarden, type GardenType } from "./hush.ts";

const TYPES = Object.keys(GARDENS) as GardenType[];

test("the same seed gives the same garden, a different seed a different one", () => {
  const a = makeGarden("cave", 123), b = makeGarden("cave", 123), c = makeGarden("cave", 124);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.walls, c.walls);
});

test("every garden is walled in, connected, and starts you far apart", () => {
  for (const type of TYPES) {
    for (let seed = 1; seed <= 40; seed++) {
      const g = makeGarden(type, seed * 7919);
      assert.equal(g.walls.length, GW * GH);
      for (let x = 0; x < GW; x++) assert.equal(g.walls[idx(x, 0)], true);
      assert.equal(g.walls[idx(g.a.x, g.a.y)], false, `${type} ${seed}: A on a wall`);
      assert.equal(g.walls[idx(g.b.x, g.b.y)], false, `${type} ${seed}: B on a wall`);
      const d = bfs(g.walls, g.a)[idx(g.b.x, g.b.y)];
      assert.ok(d >= 8, `${type} ${seed}: you start only ${d} steps apart`);
      // every open tile can be reached
      const dist = bfs(g.walls, g.a);
      g.walls.forEach((w, i) => { if (!w) assert.ok(dist[i] >= 0, `${type} ${seed}: tile ${i} is cut off`); });
    }
  }
});

test("the first step leads one tile closer, and the line of sight sees walls", () => {
  const g = makeGarden("hedge", 99);
  const step = firstStep(g.walls, g.a, g.b);
  assert.ok(step);
  const d = bfs(g.walls, g.b);
  assert.equal(d[idx(g.a.x + step.dx, g.a.y + step.dy)], d[idx(g.a.x, g.a.y)] - 1);
  assert.equal(firstStep(g.walls, g.a, g.a), null);
  const open = new Array<boolean>(GW * GH).fill(false);
  assert.equal(clearLine(open, { x: 1, y: 1 }, { x: 9, y: 5 }), true);
  open[idx(5, 3)] = true;
  assert.equal(clearLine(open, { x: 1, y: 1 }, { x: 9, y: 5 }), false);
});

test("the hum gets louder and the heartbeat faster as you get closer", () => {
  assert.ok(humLevel(2) > humLevel(10));
  assert.ok(humLevel(10) > humLevel(25));
  assert.ok(beatEvery(2) < beatEvery(15));
  assert.ok(beatEvery(0) >= 0.35 && beatEvery(100) <= 1.7);
});
