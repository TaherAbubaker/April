/** Pixel-art palette for the shared room. Warm, low-contrast, cozy. Documented in DESIGN_SYSTEM.md. */
export const C = {
  ink: "#3b2c30",
  woodDark: "#7b4a36",
  wood: "#a8693f",
  woodMid: "#8a553d",
  woodLight: "#c98b57",
  cream: "#fff3dc",
  linen: "#f0dfc6",
  linenDeep: "#e2cba8",
  petal: "#fadadf",
  blossom: "#f0a3b5",
  rose: "#c9587a",
  leaf: "#86b37a",
  leafDark: "#5e8f55",
  leafLight: "#a9d198",
  sun: "#f5c46b",
  sky: "#a8d4e6",
  plum: "#3a2d52",
  plumLight: "#5a4876",
  plumDeep: "#241b36",
  screen: "#7fe0d0",
  gold: "#f2c24f",
  goldDark: "#c8932f",
  terracotta: "#d98a62",
  terracottaDark: "#b56a45",
  sofa: "#7aa383",
  sofaDark: "#5a8265",
  sofaLight: "#98c0a0",
  pants: "#4a4a6a",
  shoe: "#3a2d3a",
  red: "#d8584a",
  blue: "#6fa8d6",
  yellow: "#f2d05b",
  white: "#ffffff",
} as const;

export type Ctx = CanvasRenderingContext2D;

export function rect(ctx: Ctx, color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Filled pixel ellipse built from scanlines so it stays crisp (no anti-aliasing). */
export function ellipse(ctx: Ctx, color: string, cx: number, cy: number, rx: number, ry: number): void {
  ctx.fillStyle = color;
  for (let dy = -Math.floor(ry); dy <= Math.floor(ry); dy++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
    if (half > 0) ctx.fillRect(Math.round(cx - half), Math.round(cy + dy), half * 2, 1);
  }
}

/** Linear blend of two #rrggbb colours, t in 0..1. */
export function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const k = Math.min(1, Math.max(0, t));
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - k) + ((pb >> shift) & 255) * k);
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("")}`;
}

export function hexToInt(hex: string): number {
  return parseInt(hex.slice(1), 16);
}
