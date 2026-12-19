/**
 * Pool balls as little spheres. Each ball keeps an orientation (a 3x3 rotation from the ball's own surface to the view),
 * rolls it as the ball moves, and is painted pixel by pixel so the stripe and the number really tumble.
 * Drawing only: the game's physics never looks at any of this.
 */
export type Mat3 = [number, number, number, number, number, number, number, number, number];

export const IDENTITY: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

const mul = (a: Mat3, b: Mat3): Mat3 => [
  a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
  a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
  a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
];

/** A rotation by `angle` about the unit axis (x, y, z) (Rodrigues). */
export function axisAngle(x: number, y: number, z: number, angle: number): Mat3 {
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  return [
    t * x * x + c, t * x * y - s * z, t * x * z + s * y,
    t * x * y + s * z, t * y * y + c, t * y * z - s * x,
    t * x * z - s * y, t * y * z + s * x, t * z * z + c,
  ];
}

/**
 * Roll a ball that just moved by (dx, dy) on the table (screen: x right, y down, z toward you).
 * With no slipping the ball turns about the axis (-dy, dx, 0) by distance / radius.
 */
export function roll(m: Mat3, dx: number, dy: number, radius: number): Mat3 {
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 1e-6) return m;
  return mul(axisAngle(-dy / d, dx / d, 0, d / radius), m);
}

/** A ball laid on the table with its number turned toward you and a little twist so no two look alike. */
export const startOrientation = (id: number): Mat3 => axisAngle(0, 0, 1, ((id * 2654435761) % 6283) / 1000);

/** Where a point fixed on the ball's surface (texture space) is in the view. */
export const toView = (m: Mat3, x: number, y: number, z: number): [number, number, number] => [
  m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z,
];

const LIGHT = (() => { const l = [-0.42, -0.55, 0.72]; const n = Math.hypot(l[0], l[1], l[2]); return l.map((v) => v / n); })();
const HALF = (() => { const h = [LIGHT[0], LIGHT[1], LIGHT[2] + 1]; const n = Math.hypot(h[0], h[1], h[2]); return h.map((v) => v / n); })();

const hexToRgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/** Paint one ball into an ImageData of size x size (the ball fills it). */
export function paintBall(img: ImageData, size: number, m: Mat3, id: number, color: string): void {
  const [cr, cg, cb] = hexToRgb(color);
  const stripe = id > 8;
  const half = size / 2;
  const data = img.data;
  data.fill(0);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const nx = (px + 0.5 - half) / half, ny = (py + 0.5 - half) / half;
      const r2 = nx * nx + ny * ny;
      if (r2 > 1) continue;
      const nz = Math.sqrt(1 - r2);
      // the same point in the ball's own frame (the matrix is a rotation, so its transpose is its inverse)
      const tx = m[0] * nx + m[3] * ny + m[6] * nz;
      const ty = m[1] * nx + m[4] * ny + m[7] * nz;
      const tz = m[2] * nx + m[5] * ny + m[8] * nz;
      let r = cr, g = cg, b = cb;
      if (id === 0) { r = 255; g = 247; b = 234; if (Math.abs(tx) > 0.93) { r = 200; g = 60; b = 60; } }
      else if (stripe) { if (Math.abs(ty) > 0.5) { r = 255; g = 247; b = 234; } }
      if (id > 0 && Math.abs(tz) > 0.86) { r = 255; g = 247; b = 234; } // the white disc under the number
      const diffuse = 0.5 + 0.5 * Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
      const spec = Math.pow(Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]), 36) * 0.55;
      const edge = 0.72 + 0.28 * nz; // darker toward the rim, so it reads as round
      const k = diffuse * edge;
      const i = (py * size + px) * 4;
      data[i] = Math.min(255, r * k + 255 * spec);
      data[i + 1] = Math.min(255, g * k + 255 * spec);
      data[i + 2] = Math.min(255, b * k + 255 * spec);
      data[i + 3] = r2 > 0.9 ? Math.round(255 * (1 - (r2 - 0.9) / 0.1)) : 255; // soft rim, no jaggies
    }
  }
}
