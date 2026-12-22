import type { MpTrail } from "@/features/arcade/classics";

/** The Braid: both fireflies' paths from all four acts, drawn over each other like two threads. */
export function BraidPicture({ a, b, size = 280, label }: { a: MpTrail; b: MpTrail; size?: number; label?: string }) {
  const pts = (t: [number, number][]) => t.map(([x, y]) => `${x},${y}`).join(" ");
  const keys = ["f1", "f2", "t", "s"] as const;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={label ?? "The braid: both paths woven together"} className="rounded-2xl" style={{ background: "radial-gradient(ellipse at 50% 40%, #1f4a5a 0%, #0f2733 80%)" }}>
      {keys.map((k, i) => (
        <g key={k} fill="none" strokeLinejoin="round" strokeLinecap="round" opacity={0.45 + i * 0.18}>
          <polyline points={pts(a[k])} stroke="#ff8fa8" strokeWidth={1.8} />
          <polyline points={pts(b[k])} stroke="#ffd36a" strokeWidth={0.8} />
        </g>
      ))}
    </svg>
  );
}
