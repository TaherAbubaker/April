import type { ReactNode } from "react";

/** Pixel backdrops for Dungeon Tales, painted from code on a 160 x 90 grid. One per `art` key in the story files. */
const SKY: Record<string, [string, string]> = {
  village: ["#f2b27a", "#f7d9a0"],
  mountain: ["#6f86a8", "#c9b6a6"],
  sea: ["#23344f", "#566d86"],
  cave: ["#1a1424", "#2b2038"],
  castle: ["#2a2036", "#4d3a58"],
  ruins: ["#2f3b3a", "#5b6b5e"],
  night: ["#0b0f26", "#1d2a4d"],
};

function starField(n: number, seed: number) {
  let x = seed;
  const r = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  return Array.from({ length: n }, () => ({ x: Math.floor(r() * 158), y: Math.floor(r() * 40), o: 0.4 + r() * 0.5 }));
}
const STARS: Record<string, { x: number; y: number; o: number }[]> = { night: starField(26, 5 * 977), sea: starField(26, 3 * 977), castle: starField(26, 6 * 977) };

function Stars({ art }: { art: string }) {
  return <>{(STARS[art] ?? []).map((p, i) => <rect key={i} x={p.x} y={p.y} width={1} height={1} fill="#fff7ea" opacity={p.o} />)}</>;
}

const SCENES: Record<string, ReactNode> = {
  village: (
    <>
      <rect y="62" width="160" height="28" fill="#4a7a3c" />
      <rect y="62" width="160" height="2" fill="#6a9a50" />
      <rect x="20" y="42" width="26" height="22" fill="#b98c5c" />
      <polygon points="16,44 33,28 50,44" fill="#8a3b34" />
      <rect x="29" y="52" width="8" height="12" fill="#4a3022" />
      <rect x="100" y="38" width="30" height="26" fill="#c9a06a" />
      <polygon points="96,40 115,22 134,40" fill="#7a3030" />
      <rect x="108" y="48" width="7" height="8" fill="#ffd36a" />
      <rect x="70" y="52" width="4" height="12" fill="#5a3a22" />
      <rect x="64" y="42" width="16" height="12" fill="#2f6b38" />
      <rect x="130" y="10" width="14" height="14" fill="#ffe08a" />
    </>
  ),
  mountain: (
    <>
      <polygon points="0,70 40,24 80,70" fill="#51607a" />
      <polygon points="50,70 100,14 150,70" fill="#3f4c66" />
      <polygon points="100,14 90,30 100,26 108,32" fill="#f1ede6" />
      <polygon points="40,24 32,36 40,33 46,38" fill="#f1ede6" />
      <rect y="66" width="160" height="24" fill="#6b5a4a" />
      <rect x="60" y="70" width="40" height="3" fill="#8a7762" />
      <rect x="20" y="60" width="3" height="3" fill="#d96a3a" />
      <rect x="132" y="56" width="3" height="3" fill="#d96a3a" />
    </>
  ),
  sea: (
    <>
      <rect y="48" width="160" height="42" fill="#1c2c46" />
      {Array.from({ length: 9 }, (_, i) => <rect key={i} x={6 + i * 18} y={54 + (i % 3) * 9} width={10} height={1} fill="#7fa0c4" opacity="0.5" />)}
      <polygon points="52,62 56,30 104,34 110,62" fill="#16161f" />
      <rect x="78" y="14" width="2" height="48" fill="#2b2b36" />
      <polygon points="80,14 80,42 104,40" fill="#34343f" />
      <polygon points="76,18 76,42 58,40" fill="#2b2b36" />
      <rect x="48" y="62" width="64" height="6" fill="#0f0f16" />
      <rect x="88" y="48" width="3" height="3" fill="#7fe0c8" opacity="0.7" />
    </>
  ),
  cave: (
    <>
      <polygon points="0,0 24,0 14,30 0,22" fill="#0e0a16" />
      <polygon points="160,0 130,0 146,34 160,26" fill="#0e0a16" />
      <polygon points="40,0 52,0 46,18" fill="#0e0a16" />
      <polygon points="100,0 114,0 106,22" fill="#0e0a16" />
      <rect y="70" width="160" height="20" fill="#120d1a" />
      <rect x="70" y="52" width="20" height="18" fill="#3a2d4a" />
      <rect x="76" y="40" width="8" height="12" fill="#7fe0c8" opacity="0.8" />
      <rect x="74" y="38" width="12" height="16" fill="#7fe0c8" opacity="0.2" />
    </>
  ),
  castle: (
    <>
      <rect x="30" y="36" width="100" height="40" fill="#46385a" />
      {Array.from({ length: 8 }, (_, i) => <rect key={i} x={30 + i * 14} y={30} width={8} height={6} fill="#46385a" />)}
      <rect x="14" y="22" width="22" height="54" fill="#3a2e4c" />
      <rect x="124" y="22" width="22" height="54" fill="#3a2e4c" />
      <rect x="70" y="52" width="20" height="24" fill="#120c1a" />
      <rect x="40" y="46" width="5" height="8" fill="#ffd36a" opacity="0.8" />
      <rect x="112" y="46" width="5" height="8" fill="#ffd36a" opacity="0.8" />
      <rect y="76" width="160" height="14" fill="#241a30" />
    </>
  ),
  ruins: (
    <>
      <rect y="68" width="160" height="22" fill="#3b4a3a" />
      <rect x="22" y="36" width="10" height="34" fill="#8a9488" />
      <rect x="22" y="32" width="14" height="5" fill="#9aa496" />
      <rect x="58" y="48" width="10" height="22" fill="#7a8478" />
      <rect x="96" y="30" width="10" height="40" fill="#8a9488" />
      <rect x="92" y="28" width="18" height="5" fill="#9aa496" />
      <rect x="128" y="52" width="10" height="18" fill="#7a8478" />
      <rect x="64" y="62" width="30" height="4" fill="#586456" />
      <rect x="100" y="60" width="3" height="3" fill="#6fa05a" />
      <rect x="26" y="56" width="3" height="3" fill="#6fa05a" />
    </>
  ),
  night: (
    <>
      <rect x="118" y="10" width="12" height="12" fill="#f3efd2" />
      <rect x="122" y="10" width="10" height="10" fill="#1d2a4d" />
      <rect y="66" width="160" height="24" fill="#10172e" />
      <rect x="26" y="40" width="14" height="28" fill="#0a0f20" />
      <rect x="96" y="46" width="22" height="22" fill="#0a0f20" />
      <rect x="64" y="56" width="3" height="3" fill="#ffd36a" />
    </>
  ),
};

export function DungeonArt({ art, className = "" }: { art: string; className?: string }) {
  const [top, bottom] = SKY[art] ?? SKY.night;
  const id = `dg-sky-${art}`;
  return (
    <svg viewBox="0 0 160 90" className={className} shapeRendering="crispEdges" role="img" aria-label={`A pixel painting of a ${art} scene`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
      </defs>
      <rect width="160" height="90" fill={`url(#${id})`} />
      <Stars art={art} />
      {SCENES[art] ?? SCENES.night}
    </svg>
  );
}
