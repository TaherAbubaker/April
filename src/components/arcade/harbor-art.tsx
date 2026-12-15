import { SHIP_H, SHIP_PALETTE, SHIP_SPRITES, SHIP_W } from "@/features/arcade/harbor-sprites";
import type { Lamp } from "@/features/arcade/harbor";

/** One pixel boat. A ghost is faint and bluish; trouble adds a small badge above it. */
export function ShipSprite({ kind, size = 96, ghost = false, trouble = 0, label }: { kind: number; size?: number; ghost?: boolean; trouble?: number; label?: string }) {
  const rows = SHIP_SPRITES[kind] ?? SHIP_SPRITES[0];
  return (
    <svg viewBox={`0 0 ${SHIP_W} ${SHIP_H + 3}`} width={size} height={(size * (SHIP_H + 3)) / SHIP_W} shapeRendering="crispEdges" role="img" aria-label={label ?? "boat"} style={ghost ? { opacity: 0.45, filter: "hue-rotate(160deg) saturate(0.6)" } : undefined}>
      {rows.flatMap((row, y) =>
        [...row].map((ch, x) => (ch === "." ? null : <rect key={`${x}-${y}`} x={x} y={y + 3} width="1.02" height="1.02" fill={SHIP_PALETTE[ch]} />)),
      )}
      {trouble === 1 ? (
        <g aria-label="low on oil">
          <rect x="1" y="0" width="3" height="3" fill="#f2c36b" />
          <rect x="2" y="1" width="1" height="1" fill="#2b2233" />
        </g>
      ) : null}
      {trouble === 2 ? (
        <g aria-label="taking water">
          <rect x="1" y="1" width="3" height="2" fill="#4fa3e0" />
          <rect x="2" y="0" width="1" height="1" fill="#4fa3e0" />
        </g>
      ) : null}
    </svg>
  );
}

/** A lamp's colour and shape together, lit or dark. */
export function LampShape({ lamp, size = 36, lit = true }: { lamp: Lamp; size?: number; lit?: boolean }) {
  const fill = lit ? lamp.color : "rgba(255,255,255,0.14)";
  const stroke = lit ? "#fff7e0" : "rgba(255,255,255,0.3)";
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} role="img" aria-label={`${lamp.name} lamp`} style={lit ? { filter: `drop-shadow(0 0 6px ${lamp.color})` } : undefined}>
      {lamp.shape === "circle" ? <circle cx="10" cy="10" r="7" fill={fill} stroke={stroke} strokeWidth="1.5" /> : null}
      {lamp.shape === "diamond" ? <polygon points="10,2 18,10 10,18 2,10" fill={fill} stroke={stroke} strokeWidth="1.5" /> : null}
      {lamp.shape === "square" ? <rect x="3.5" y="3.5" width="13" height="13" fill={fill} stroke={stroke} strokeWidth="1.5" /> : null}
      {lamp.shape === "ring" ? <circle cx="10" cy="10" r="6" fill="none" stroke={lit ? lamp.color : stroke} strokeWidth="3.5" /> : null}
    </svg>
  );
}
