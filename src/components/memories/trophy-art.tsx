import type { Rarity } from "@/features/memories/trophies";

/** A pixel trophy: the metal says how rare it is, the little badge on the cup says what it is for. */
const W = 14;
const H = 16;

/** Rows of the cup, base and stem as [first, last] columns that are filled. */
const BODY: ReadonlyArray<readonly [number, number]> = [
  [2, 11], [2, 11], [2, 11], [2, 11], [2, 11], [2, 11], [3, 10], [4, 9], [5, 8], [6, 7], [6, 7], [5, 8], [4, 9], [3, 10], [3, 10],
];

const METAL: Record<Rarity, { b: string; h: string; s: string; o: string; e: string }> = {
  common: { b: "#c98b57", h: "#e8b987", s: "#a06a3e", o: "#6b4326", e: "#6b4326" },
  uncommon: { b: "#aebfce", h: "#e3edf5", s: "#8195a8", o: "#4a5b6b", e: "#4a5b6b" },
  rare: { b: "#d9708f", h: "#f6b6c8", s: "#b04a68", o: "#6e2a3f", e: "#fff0f4" },
  legendary: { b: "#f2c24f", h: "#fff0a8", s: "#d79a22", o: "#8a5a12", e: "#8a5a12" },
};

/** 5 x 4 badges. */
const BADGE: Record<string, string[]> = {
  Playing: ["XX...", "XXXX.", "XXXX.", "XX..."],
  Winning: ["..X..", "XXXXX", ".XXX.", ".X.X."],
  Together: [".X.X.", "XXXXX", ".XXX.", "..X.."],
  Exploring: ["..X..", ".XXX.", "XXXXX", ".XXX."],
  Harbor: ["..X..", ".XXX.", ".XXX.", "XXXXX"],
  Music: ["..XXX", "..X..", "XXX..", "XXX.."],
  Memories: [".XXX.", "XXXXX", "XX.XX", "XXXXX"],
  Studio: ["...XX", "..XX.", ".XX..", "XX..."],
  Chat: ["XXXXX", "XXXXX", "XXXXX", "XX..."],
};

export function trophyCells(rarity: Rarity, category: string): { x: number; y: number; c: string }[] {
  const m = METAL[rarity];
  const cells: { x: number; y: number; c: string }[] = [];
  const put = (x: number, y: number, c: string) => cells.push({ x, y, c });
  BODY.forEach(([l, r], y) => {
    for (let x = l; x <= r; x++) {
      const edge = x === l || x === r || y === 0;
      const base = y >= 11;
      put(x, y, edge ? m.o : base ? (y >= 13 ? m.s : m.b) : x === l + 1 && y < 6 ? m.h : x === r - 1 && y < 6 ? m.s : m.b);
    }
  });
  // handles
  for (const [x, y] of [[0, 1], [1, 1], [0, 2], [0, 3], [0, 4], [1, 4], [13, 1], [12, 1], [13, 2], [13, 3], [13, 4], [12, 4]] as const) put(x, y, m.o);
  // the badge
  (BADGE[category] ?? BADGE.Playing).forEach((row, dy) => {
    [...row].forEach((ch, dx) => {
      if (ch === "X") put(4 + dx, 2 + dy, m.e);
    });
  });
  if (rarity === "legendary") for (const [x, y] of [[1, 7], [12, 6], [0, 11], [13, 10]] as const) put(x, y, m.h);
  return cells;
}

export function TrophyArt({ rarity, category, locked = false, size = 40, className, label }: { rarity: Rarity; category: string; locked?: boolean; size?: number; className?: string; label?: string }) {
  const cells = trophyCells(rarity, category);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width={(size * W) / H}
      height={size}
      shapeRendering="crispEdges"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={className}
      style={locked ? { filter: "grayscale(1) brightness(1.4)", opacity: 0.6 } : rarity === "legendary" ? { filter: "drop-shadow(0 0 2px #f2c24f)" } : undefined}
    >
      {cells.map((c, i) => (
        <rect key={i} x={c.x} y={c.y} width="1.02" height="1.02" fill={locked ? "#c9c2b6" : c.c} />
      ))}
    </svg>
  );
}
