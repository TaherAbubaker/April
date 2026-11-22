import { cn } from "@/lib/cn";

/** Pixel blossom + wordmark. The mark is 7x7 "pixels" drawn as SVG rects. */
export function Logo({ className, size = 28 }: { className?: string; size?: number }) {
  const P = "#f0a3b5";
  const D = "#c9587a";
  const Y = "#f5c46b";
  const cells: Array<[number, number, string]> = [
    [3, 0, P], [2, 1, P], [3, 1, P], [4, 1, P],
    [0, 3, P], [1, 2, P], [1, 3, P], [1, 4, P],
    [5, 2, P], [5, 3, P], [5, 4, P], [6, 3, P],
    [2, 5, P], [3, 5, P], [4, 5, P], [3, 6, P],
    [2, 2, D], [4, 2, D], [2, 4, D], [4, 4, D],
    [2, 3, P], [4, 3, P], [3, 2, P], [3, 4, P],
    [3, 3, Y],
  ];
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <svg width={size} height={size} viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden="true">
        {cells.map(([x, y, fill]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={fill} />
        ))}
      </svg>
      <span className="font-display text-2xl font-semibold tracking-tight text-ink">April</span>
    </span>
  );
}
