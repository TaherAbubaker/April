import { glyphRects } from "@/features/room/emotes";
import { KINDS, KIND_PALETTE } from "@/features/calendar/kinds";
import type { EventKind } from "@/features/calendar/dates";

/** A small pixel picture for each kind of date. */
export function KindIcon({ kind, size = 28 }: { kind: EventKind; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 9 9" shapeRendering="crispEdges" aria-hidden="true" className="shrink-0">
      {glyphRects(KINDS[kind].glyph, KIND_PALETTE).map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.color} />
      ))}
    </svg>
  );
}
