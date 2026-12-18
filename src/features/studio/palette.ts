/** April's 16 colours. A picture is a string with one character per pixel: '0'-'f' = palette index, '.' = see-through. */
export const PALETTE: readonly { key: string; name: string; hex: string }[] = [
  { key: "0", name: "Ink", hex: "#3b2c30" },
  { key: "1", name: "Cream", hex: "#fff8ee" },
  { key: "2", name: "Rose", hex: "#e8537a" },
  { key: "3", name: "Blossom", hex: "#f4a6bb" },
  { key: "4", name: "Petal", hex: "#fbd9e2" },
  { key: "5", name: "Sun", hex: "#f5c46b" },
  { key: "6", name: "Orange", hex: "#ef8d4c" },
  { key: "7", name: "Leaf", hex: "#7fb96a" },
  { key: "8", name: "Forest", hex: "#4a8a5c" },
  { key: "9", name: "Sky", hex: "#7ec3e6" },
  { key: "a", name: "Blue", hex: "#4a7fc1" },
  { key: "b", name: "Lavender", hex: "#b79be0" },
  { key: "c", name: "Plum", hex: "#7a4f9e" },
  { key: "d", name: "Wood", hex: "#a8754f" },
  { key: "e", name: "Sand", hex: "#e6cfa0" },
  { key: "f", name: "Stone", hex: "#9a9096" },
];

export const HEX: Record<string, string> = Object.fromEntries(PALETTE.map((p) => [p.key, p.hex]));
export const PIXEL_SIZE = 32;
export const STICKER_SIZE = 16;

export interface Art {
  w: number;
  h: number;
  px: string;
}

export const emptyPx = (w: number, h = w): string => ".".repeat(w * h);
export const isValidPx = (px: string, w: number, h = w): boolean => px.length === w * h && /^[0-9a-f.]+$/.test(px);

export function setPixel(px: string, w: number, x: number, y: number, ch: string): string {
  const i = y * w + x;
  if (x < 0 || y < 0 || x >= w || i >= px.length || px[i] === ch) return px;
  return px.slice(0, i) + ch + px.slice(i + 1);
}

/** Paints a square brush of `size` centred (as near as it can) on a cell. */
export function stamp(px: string, w: number, x: number, y: number, size: number, ch: string): string {
  const h = px.length / w;
  const off = Math.floor((size - 1) / 2);
  const out = px.split("");
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      const cx = x - off + dx;
      const cy = y - off + dy;
      if (cx >= 0 && cy >= 0 && cx < w && cy < h) out[cy * w + cx] = ch;
    }
  }
  return out.join("");
}

/** The cells on a straight line between two cells (so a quick drag leaves no gaps). */
export function line(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  const pts: [number, number][] = [];
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  for (;;) {
    pts.push([x, y]);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
  return pts;
}

/** Paint bucket: replaces the connected region of the same colour. */
export function floodFill(px: string, w: number, x: number, y: number, ch: string): string {
  const h = px.length / w;
  if (x < 0 || y < 0 || x >= w || y >= h) return px;
  const target = px[y * w + x];
  if (target === ch) return px;
  const out = px.split("");
  const stack: number[] = [y * w + x];
  while (stack.length) {
    const i = stack.pop()!;
    if (out[i] !== target) continue;
    out[i] = ch;
    const cx = i % w;
    const cy = (i - cx) / w;
    if (cx > 0) stack.push(i - 1);
    if (cx < w - 1) stack.push(i + 1);
    if (cy > 0) stack.push(i - w);
    if (cy < h - 1) stack.push(i + w);
  }
  return out.join("");
}

export const isBlank = (px: string): boolean => /^\.+$/.test(px);
