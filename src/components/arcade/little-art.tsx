import { objectOf, PAL } from "@/features/arcade/little-things";

/** One little pixel object on a soft tile. */
export function LittleObject({ obj, size = 48, tile = true, label }: { obj: string; size?: number; tile?: boolean; label?: string }) {
  const o = objectOf(obj);
  return (
    <svg viewBox="-1 -1 10 10" width={size} height={size} shapeRendering="crispEdges" role="img" aria-label={label ?? o?.name ?? "a little thing"}>
      {tile ? <rect x="-1" y="-1" width="10" height="10" rx="1.4" fill="#4a3b66" /> : null}
      {o?.rows.flatMap((row, y) => [...row].map((ch, x) => (ch === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill={PAL[ch]} />)))}
    </svg>
  );
}
