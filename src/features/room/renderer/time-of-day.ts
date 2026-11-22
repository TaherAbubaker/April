/** Pure day/night model: given a local hour, describe the sky and how dark the room should feel. */
import { C, mix, rect, type Ctx } from "./palette";

export interface SkyState {
  top: string;
  bottom: string;
  /** 0 (bright day) .. ~0.5 (deep night). Drives the tint applied to the whole room. */
  darkness: number;
  /** 0..1 star visibility. */
  stars: number;
  /** Sun or moon, with t = 0..1 progress across the sky. */
  body: { kind: "sun" | "moon"; t: number };
}

interface Stop {
  hour: number;
  top: string;
  bottom: string;
  darkness: number;
  stars: number;
}

// Hours are 0..24; the list wraps (24 == 0).
const STOPS: readonly Stop[] = [
  { hour: 0, top: "#141030", bottom: "#2b2350", darkness: 0.52, stars: 1 },
  { hour: 5, top: "#1c1840", bottom: "#4a3a6a", darkness: 0.45, stars: 0.8 },
  { hour: 6.5, top: "#6b8fc4", bottom: "#f7b79a", darkness: 0.16, stars: 0.1 },
  { hour: 8, top: "#8fc7e8", bottom: "#d6ecf5", darkness: 0.0, stars: 0 },
  { hour: 13, top: "#7cbfe6", bottom: "#cfe9f4", darkness: 0.0, stars: 0 },
  { hour: 17, top: "#8fc0e0", bottom: "#f5d9a8", darkness: 0.03, stars: 0 },
  { hour: 18.5, top: "#c97ba0", bottom: "#f7a76b", darkness: 0.18, stars: 0 },
  { hour: 20, top: "#3a2f66", bottom: "#c8708a", darkness: 0.38, stars: 0.5 },
  { hour: 21.5, top: "#1c1840", bottom: "#3a2f66", darkness: 0.5, stars: 1 },
  { hour: 24, top: "#141030", bottom: "#2b2350", darkness: 0.52, stars: 1 },
];

export function normaliseHour(h: number): number {
  return ((h % 24) + 24) % 24;
}

export function skyForHour(hourInput: number): SkyState {
  const hour = normaliseHour(hourInput);
  let a = STOPS[0];
  let b = STOPS[STOPS.length - 1];
  for (let i = 0; i < STOPS.length - 1; i++) {
    if (hour >= STOPS[i].hour && hour <= STOPS[i + 1].hour) {
      a = STOPS[i];
      b = STOPS[i + 1];
      break;
    }
  }
  const t = b.hour === a.hour ? 0 : (hour - a.hour) / (b.hour - a.hour);
  const isDay = hour >= 6 && hour < 19;
  const body: SkyState["body"] = isDay
    ? { kind: "sun", t: (hour - 6) / 13 }
    : { kind: "moon", t: (hour >= 19 ? hour - 19 : hour + 5) / 11 };

  return {
    top: mix(a.top, b.top, t),
    bottom: mix(a.bottom, b.bottom, t),
    darkness: a.darkness + (b.darkness - a.darkness) * t,
    stars: a.stars + (b.stars - a.stars) * t,
    body,
  };
}

// Fixed pseudo-random star field so stars don't jump around between repaints.
const STARS: ReadonlyArray<[number, number]> = [
  [3, 2], [9, 6], [14, 3], [20, 9], [26, 4], [31, 8], [35, 2], [6, 12], [17, 14], [29, 13], [11, 1], [24, 1],
];

/** Paints the window view (width x height pixels), in banded steps to keep the pixel look. */
export function paintSky(ctx: Ctx, width: number, height: number, sky: SkyState, driftPx: number): void {
  const bands = 6;
  for (let i = 0; i < bands; i++) {
    const y0 = Math.floor((i * height) / bands);
    const y1 = Math.floor(((i + 1) * height) / bands);
    rect(ctx, mix(sky.top, sky.bottom, i / (bands - 1)), 0, y0, width, y1 - y0);
  }

  if (sky.stars > 0.05) {
    ctx.globalAlpha = Math.min(1, sky.stars);
    for (const [x, y] of STARS) if (x < width && y < height * 0.6) rect(ctx, C.cream, x, y, 1, 1);
    ctx.globalAlpha = 1;
  }

  // sun / moon follow a shallow arc
  const bx = Math.round(4 + sky.body.t * (width - 12));
  const by = Math.round(height * 0.62 - Math.sin(sky.body.t * Math.PI) * height * 0.5);
  if (sky.body.kind === "sun") {
    rect(ctx, C.sun, bx, by, 5, 5);
    rect(ctx, "#fde6a8", bx + 1, by + 1, 3, 3);
  } else {
    rect(ctx, C.cream, bx, by, 5, 5);
    rect(ctx, sky.top, bx + 2, by - 1, 4, 4); // crescent bite
  }

  // clouds drift left to right; dimmer and bluer after dark
  const cloud = sky.darkness > 0.3 ? "#6a5d94" : C.white;
  ctx.globalAlpha = sky.darkness > 0.3 ? 0.55 : 0.9;
  for (const [offset, y, w] of [[0, 7, 12], [22, 15, 9]] as const) {
    const x = ((offset + driftPx) % (width + 20)) - 10;
    rect(ctx, cloud, x, y, w, 2);
    rect(ctx, cloud, x + 2, y - 1, w - 5, 1);
  }
  ctx.globalAlpha = 1;

  // distant rooftops along the bottom
  const roof = mix(sky.bottom, "#3a2d52", 0.55);
  for (const [x, w, h] of [[0, 8, 5], [8, 6, 8], [14, 9, 4], [23, 7, 7], [30, 8, 5]] as const) {
    rect(ctx, roof, x, height - h, w, h);
  }
}
