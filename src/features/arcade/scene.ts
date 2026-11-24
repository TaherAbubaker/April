/**
 * The April Arcade: a small pixel-art room painted on a 320x180 canvas (the same logical size as Home).
 * It is the Games page's "something special at the top": both of you at a card table under a neon sign,
 * Lucky on her cushion, the jukebox in the corner. It draws from a plain `view` object, so React owns the
 * state and this file only paints.
 */
import type { Weather } from "@/features/room/ambience";
import { paintAvatar, AVATAR_SIZE } from "@/features/room/renderer/avatar";
import { paintCat, CAT_SIZE, type CatFrame } from "@/features/room/renderer/cat";
import { C, ellipse, rect, type Ctx } from "@/features/room/renderer/palette";
import { SPRITES } from "@/features/room/renderer/sprites";
import { FERN_STAGES } from "@/features/room/renderer/sprites-growth";
import type { AvatarConfig } from "@/features/room/types";

export const ARCADE_W = 320;
export const ARCADE_H = 180;

/** Where things are, in canvas pixels. The page positions its clickable overlays from these. */
export const SPOTS = {
  meSeat: { x: 106, y: 148 },
  partnerSeat: { x: 214, y: 148 },
  table: { x: 160, y: 142 },
  board: { x: 226, y: 22, w: 78, h: 50 },
  jukebox: { x: 286, y: 122 },
  cat: { x: 52, y: 170 },
} as const;

export interface ArcadeView {
  me: AvatarConfig;
  partner: AvatarConfig | null;
  /** Your person is at the table right now. */
  partnerSeated: boolean;
  catAccessory: string | null;
  /** Which fern stage grows in the corner (it follows the room level). */
  fernStage: number;
  jukeboxPlaying: boolean;
  /** A game is on the table. */
  matchActive: boolean;
  weather: Weather;
  reducedMotion: boolean;
}

// ---------------------------------------------------------------- tiny pixel font for the neon sign
const GLYPHS: Record<string, string[]> = {
  A: ["010", "101", "111", "101", "101"],
  P: ["111", "101", "111", "100", "100"],
  R: ["110", "101", "110", "101", "101"],
  I: ["111", "010", "010", "010", "111"],
  L: ["100", "100", "100", "100", "111"],
  C: ["011", "100", "100", "100", "011"],
  D: ["110", "101", "101", "101", "110"],
  E: ["111", "100", "110", "100", "111"],
};

function neonText(ctx: Ctx, text: string, x: number, y: number, scale: number, color: string, glow: string, alpha: number) {
  let cx = x;
  for (const ch of text) {
    const g = GLYPHS[ch];
    if (!g) {
      cx += 2 * scale;
      continue;
    }
    g.forEach((row, ry) =>
      [...row].forEach((bit, rx) => {
        if (bit !== "1") return;
        ctx.globalAlpha = 0.22 * alpha;
        ctx.fillStyle = glow;
        ctx.fillRect(cx + rx * scale - 1, y + ry * scale - 1, scale + 2, scale + 2);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.fillRect(cx + rx * scale, y + ry * scale, scale, scale);
      }),
    );
    cx += 4 * scale;
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- cached sprites
type Sprite = HTMLCanvasElement;
function make(w: number, h: number, paint: (ctx: Ctx) => void): Sprite {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d")!);
  return c;
}

class Cache {
  private map = new Map<string, Sprite>();
  get(key: string, w: number, h: number, paint: (ctx: Ctx) => void): Sprite {
    let s = this.map.get(key);
    if (!s) {
      s = make(w, h, paint);
      this.map.set(key, s);
    }
    return s;
  }
}

function drawSprite(ctx: Ctx, s: Sprite, x: number, y: number, flip = false) {
  if (!flip) {
    ctx.drawImage(s, Math.round(x), Math.round(y));
    return;
  }
  ctx.save();
  ctx.translate(Math.round(x) + s.width, Math.round(y));
  ctx.scale(-1, 1);
  ctx.drawImage(s, 0, 0);
  ctx.restore();
}

// ---------------------------------------------------------------- the static room (painted once)
function paintRoom(ctx: Ctx) {
  // wall: deep plum with soft vertical stripes
  rect(ctx, "#2b2142", 0, 0, ARCADE_W, 112);
  for (let x = 0; x < ARCADE_W; x += 16) rect(ctx, "#31264b", x, 0, 8, 112);
  // stars on the wall paper
  for (const [x, y] of [[20, 10], [64, 18], [130, 8], [190, 14], [254, 8], [300, 16], [96, 40], [210, 44], [24, 62]] as const) {
    rect(ctx, "#5a4876", x, y, 1, 1);
  }
  // wainscot
  rect(ctx, "#3a2d52", 0, 92, ARCADE_W, 20);
  rect(ctx, "#4a3a66", 0, 92, ARCADE_W, 2);
  rect(ctx, "#241b36", 0, 110, ARCADE_W, 2);
  for (let x = 6; x < ARCADE_W; x += 26) rect(ctx, "#33274c", x, 97, 18, 11);

  // carpet: dark with a pink diamond pattern
  rect(ctx, "#3a2646", 0, 112, ARCADE_W, 68);
  for (let y = 114; y < ARCADE_H; y += 8) {
    for (let x = ((y / 8) % 2) * 8; x < ARCADE_W; x += 16) {
      rect(ctx, "#53345f", x + 3, y + 2, 2, 2);
      rect(ctx, "#4a2f58", x + 4, y + 4, 2, 2);
    }
  }
  rect(ctx, "#241b36", 0, 112, ARCADE_W, 1);

  // window (left): night sky, moon and a sill
  rect(ctx, C.woodDark, 12, 24, 50, 58);
  rect(ctx, "#1d2748", 15, 27, 44, 52);
  for (const [x, y] of [[20, 33], [30, 40], [50, 31], [42, 50], [24, 58], [54, 62], [36, 70]] as const) rect(ctx, "#cfe3ff", x, y, 1, 1);
  ellipse(ctx, "#f6edc8", 48, 40, 5, 5);
  ellipse(ctx, "#1d2748", 50, 38, 4, 4);
  rect(ctx, C.woodDark, 36, 27, 2, 52);
  rect(ctx, C.woodDark, 15, 52, 44, 2);
  rect(ctx, C.woodLight, 10, 82, 54, 3);

  // chalkboard (right): text is drawn by the page so it stays crisp
  const b = SPOTS.board;
  rect(ctx, C.woodDark, b.x - 3, b.y - 3, b.w + 6, b.h + 6);
  rect(ctx, "#27402f", b.x, b.y, b.w, b.h);
  rect(ctx, "#2f4d39", b.x, b.y, b.w, 3);
  rect(ctx, "#e8e2cf", b.x + 6, b.y + b.h - 7, 10, 1); // chalk dust
  rect(ctx, C.woodLight, b.x + 40, b.y + b.h + 1, 6, 2);

  // a rug under the table
  ellipse(ctx, "#5a2f58", 160, 150, 70, 20);
  ellipse(ctx, "#6b3a66", 160, 150, 64, 17);
  ellipse(ctx, "#5a2f58", 160, 150, 56, 13);
}

// ---------------------------------------------------------------- the frame
export interface ArcadeRenderer {
  draw(view: ArcadeView, nowMs: number): void;
}

export function createArcadeRenderer(canvas: HTMLCanvasElement): ArcadeRenderer {
  canvas.width = ARCADE_W;
  canvas.height = ARCADE_H;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  const room = make(ARCADE_W, ARCADE_H, paintRoom);
  const cache = new Cache();

  const cabinet = cache.get("cab", 24, 48, (c) => SPRITES.arcade.paint(c));
  const jukebox = cache.get("juke", 22, 36, (c) => SPRITES.jukebox.paint(c));

  return {
    draw(view, now) {
      const t = view.reducedMotion ? 0 : now;
      ctx.clearRect(0, 0, ARCADE_W, ARCADE_H);
      ctx.drawImage(room, 0, 0);

      // ---- weather in the window
      const clip = { x: 15, y: 27, w: 44, h: 52 };
      ctx.save();
      ctx.beginPath();
      ctx.rect(clip.x, clip.y, clip.w, clip.h);
      ctx.clip();
      if (view.weather === "snow" || view.weather === "rain") {
        const snow = view.weather === "snow";
        for (let i = 0; i < 16; i++) {
          const speed = snow ? 0.012 : 0.07;
          const y = (((i * 37) % clip.h) + t * speed + i * 9) % clip.h;
          const x = clip.x + ((i * 17 + (snow ? Math.sin(t / 900 + i) * 3 : 0)) % clip.w);
          if (snow) rect(ctx, "#f4f8ff", Math.round(x), clip.y + Math.round(y), 1, 1);
          else rect(ctx, "#8fb4e8", Math.round(x), clip.y + Math.round(y), 1, 2);
        }
      } else if (view.weather === "cloudy") {
        rect(ctx, "#39456b", 15, 27, 44, 12);
        ellipse(ctx, "#4a5780", 28, 36, 10, 4);
        ellipse(ctx, "#4a5780", 46, 34, 9, 4);
      }
      ctx.restore();

      // ---- neon sign (a gentle flicker on the first letter)
      const flicker = view.reducedMotion ? 1 : Math.sin(t / 130) > 0.97 || Math.sin(t / 2300) > 0.995 ? 0.45 : 1;
      neonText(ctx, "APRIL", 110, 14, 2, "#ffd3e0", "#f0a3b5", flicker);
      neonText(ctx, "ARCADE", 154, 14, 2, "#ffe7a8", "#f5c46b", 1);
      rect(ctx, "#f0a3b5", 110, 27, 98, 1);

      // ---- cabinets: the second screen blinks, the first glows when a game is on
      drawSprite(ctx, cabinet, 80, 68);
      drawSprite(ctx, cabinet, 108, 68);
      const blink = Math.floor(t / 600) % 2 === 0;
      rect(ctx, view.matchActive ? "#b8f2e8" : "#4fa89a", 85, 79, 14, 12);
      rect(ctx, blink ? "#f0a3b5" : "#7fe0d0", 113, 79, 14, 12);
      if (view.matchActive) {
        ctx.globalAlpha = 0.18 + (view.reducedMotion ? 0 : 0.1 * Math.sin(t / 220));
        ellipse(ctx, "#7fe0d0", 92, 100, 26, 26);
        ctx.globalAlpha = 1;
      }

      // ---- fern/tree in the corner (it grows with the room level)
      const fernDef = FERN_STAGES[Math.max(0, Math.min(FERN_STAGES.length - 1, view.fernStage))];
      const fern = cache.get(`fern${view.fernStage}`, fernDef.width, fernDef.height, (c) => fernDef.paint(c));
      drawSprite(ctx, fern, 150 - fernDef.width / 2 - 78, 124 - fernDef.height); // beside the window

      // ---- jukebox (and notes when it plays)
      drawSprite(ctx, jukebox, SPOTS.jukebox.x - 11, SPOTS.jukebox.y - 36 + 12);
      if (view.jukeboxPlaying) {
        ctx.globalAlpha = 0.3 + (view.reducedMotion ? 0 : 0.15 * Math.sin(t / 260));
        ellipse(ctx, "#f0a3b5", SPOTS.jukebox.x, SPOTS.jukebox.y - 12, 16, 16);
        ctx.globalAlpha = 1;
        if (!view.reducedMotion) {
          for (let i = 0; i < 3; i++) {
            const p = ((t / 1400 + i / 3) % 1);
            ctx.globalAlpha = 1 - p;
            rect(ctx, "#f0a3b5", SPOTS.jukebox.x - 4 + i * 4 + Math.round(Math.sin(p * 6 + i) * 3), SPOTS.jukebox.y - 40 - Math.round(p * 20), 2, 3);
          }
          ctx.globalAlpha = 1;
        }
      }

      // ---- table lamp light pooling on the table
      const g = ctx.createRadialGradient(160, 138, 4, 160, 140, 62);
      g.addColorStop(0, "rgba(255,214,150,0.30)");
      g.addColorStop(1, "rgba(255,214,150,0)");
      ctx.fillStyle = g;
      ctx.fillRect(90, 100, 140, 80);

      // ---- chairs (backs behind the people)
      const chair = (x: number, flip: boolean) => {
        rect(ctx, C.woodDark, x - 9, 128, 4, 22);
        rect(ctx, C.wood, x - 9, 128, 2, 22);
        rect(ctx, C.woodDark, x - 9, 148, 20, 3);
        rect(ctx, C.woodMid, x - 7, 151, 2, 8);
        rect(ctx, C.woodMid, x + 7, 151, 2, 8);
        void flip;
      };
      // left chair back is on the left; right chair back is on the right
      ctx.save();
      chair(SPOTS.meSeat.x - 2, false);
      ctx.restore();
      ctx.save();
      ctx.translate(2 * SPOTS.partnerSeat.x + 2, 0);
      ctx.scale(-1, 1);
      chair(SPOTS.partnerSeat.x - 2, true);
      ctx.restore();

      // ---- the card table
      rect(ctx, C.woodMid, 154, 150, 12, 14);
      ellipse(ctx, C.woodDark, 160, 142, 33, 11);
      ellipse(ctx, "#2f7a4f", 160, 141, 30, 9);
      ellipse(ctx, "#3a8f5e", 160, 140, 26, 7);
      // cards on the table
      const cardAt = (x: number, y: number, color: string) => {
        rect(ctx, "#fff7ea", x, y, 6, 8);
        rect(ctx, color, x + 1, y + 1, 4, 6);
      };
      if (view.matchActive) {
        cardAt(152, 134, "#d8584a");
        cardAt(160, 135, "#6fa8d6");
        cardAt(168, 134, "#f2d05b");
        rect(ctx, "#241b36", 146, 138, 6, 8);
        rect(ctx, "#f0a3b5", 147, 139, 4, 6);
      } else {
        rect(ctx, "#241b36", 156, 136, 6, 8);
        rect(ctx, "#f0a3b5", 157, 137, 4, 6);
      }

      // ---- the two of you
      const bob = view.reducedMotion ? 0 : Math.floor(t / 700) % 2;
      const seated = AVATAR_SIZE.sit;
      const meSprite = cache.get(`me-${JSON.stringify(view.me)}`, seated.width, seated.height, (c) => paintAvatar(c, view.me, "sit"));
      drawSprite(ctx, meSprite, SPOTS.meSeat.x - 9, SPOTS.meSeat.y - seated.height + 2 + bob);
      if (view.partner && view.partnerSeated) {
        const sp = cache.get(`pa-${JSON.stringify(view.partner)}`, seated.width, seated.height, (c) => paintAvatar(c, view.partner!, "sit"));
        drawSprite(ctx, sp, SPOTS.partnerSeat.x - 9, SPOTS.partnerSeat.y - seated.height + 2 + (view.reducedMotion ? 0 : 1 - bob), true);
        // a small heart drifts up when you're both here
        if (!view.reducedMotion) {
          const p = (t / 2600) % 1;
          if (p < 0.6) {
            ctx.globalAlpha = 1 - p / 0.6;
            rect(ctx, "#f0a3b5", 158, 116 - Math.round(p * 14), 2, 2);
            rect(ctx, "#f0a3b5", 161, 116 - Math.round(p * 14), 2, 2);
            rect(ctx, "#f0a3b5", 159, 118 - Math.round(p * 14), 3, 1);
            ctx.globalAlpha = 1;
          }
        }
      }

      // ---- Lucky on her cushion (awake and watching while a game is on)
      ellipse(ctx, "#7a3a56", SPOTS.cat.x, SPOTS.cat.y - 2, 15, 5);
      ellipse(ctx, "#c9587a", SPOTS.cat.x, SPOTS.cat.y - 4, 13, 4);
      const frame: CatFrame = view.matchActive ? (Math.floor(t / 900) % 2 ? "sit1" : "sit0") : Math.floor(t / 1100) % 2 ? "sleep1" : "sleep0";
      const lucky = cache.get(`cat-${frame}-${view.catAccessory ?? ""}`, CAT_SIZE.width, CAT_SIZE.height, (c) => paintCat(c, frame, view.catAccessory));
      drawSprite(ctx, lucky, SPOTS.cat.x - CAT_SIZE.width / 2, SPOTS.cat.y - CAT_SIZE.height - 1);
      if (!view.matchActive && !view.reducedMotion) {
        const p = (t / 2200) % 1;
        ctx.globalAlpha = 1 - p;
        rect(ctx, "#dcd2f0", SPOTS.cat.x + 6, SPOTS.cat.y - 22 - Math.round(p * 8), 3, 1);
        rect(ctx, "#dcd2f0", SPOTS.cat.x + 7, SPOTS.cat.y - 21 - Math.round(p * 8), 1, 1);
        rect(ctx, "#dcd2f0", SPOTS.cat.x + 6, SPOTS.cat.y - 20 - Math.round(p * 8), 3, 1);
        ctx.globalAlpha = 1;
      }

      // ---- evening vignette so the neon feels like the light source
      const v = ctx.createRadialGradient(160, 100, 60, 160, 100, 200);
      v.addColorStop(0, "rgba(20,10,40,0)");
      v.addColorStop(1, "rgba(20,10,40,0.45)");
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, ARCADE_W, ARCADE_H);
    },
  };
}
