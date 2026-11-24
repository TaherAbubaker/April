/**
 * Pixel-art UNO cards, painted at runtime on a tiny canvas (24x34) and handed to <img> tags as data URLs,
 * so they stay crisp at any whole-number zoom. Same hand-built style as the rest of April.
 */
import { C, ellipse, rect, type Ctx } from "@/features/room/renderer/palette";
import { parseCard, type UnoColor } from "./uno";

export const CARD_W = 24;
export const CARD_H = 34;

const FACE: Record<UnoColor, string> = { r: "#d8584a", y: "#f2d05b", g: "#6fae78", b: "#5b95cf" };
const WILD = "#2b2142";
const PAPER = "#fff7ea";

const GLYPH: Record<string, string[]> = {
  "0": ["111", "101", "101", "101", "111"],
  "1": ["010", "110", "010", "010", "111"],
  "2": ["111", "001", "111", "100", "111"],
  "3": ["111", "001", "111", "001", "111"],
  "4": ["101", "101", "111", "001", "001"],
  "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"],
  "7": ["111", "001", "010", "010", "010"],
  "8": ["111", "101", "111", "101", "111"],
  "9": ["111", "101", "111", "001", "111"],
  "+": ["000", "010", "111", "010", "000"],
};

function glyph(ctx: Ctx, ch: string, x: number, y: number, scale: number, color: string) {
  GLYPH[ch].forEach((row, ry) => [...row].forEach((bit, rx) => bit === "1" && rect(ctx, color, x + rx * scale, y + ry * scale, scale, scale)));
}

function base(ctx: Ctx, face: string) {
  rect(ctx, "#241b36", 1, 0, CARD_W - 2, CARD_H); // dark outline
  rect(ctx, "#241b36", 0, 1, CARD_W, CARD_H - 2);
  rect(ctx, PAPER, 1, 1, CARD_W - 2, CARD_H - 2);
  rect(ctx, face, 3, 3, CARD_W - 6, CARD_H - 6);
}

function quartered(ctx: Ctx, cx: number, cy: number, rx: number, ry: number) {
  ellipse(ctx, PAPER, cx, cy, rx + 1, ry + 1);
  const colors: UnoColor[] = ["r", "y", "g", "b"];
  // four quarters of the oval
  ellipse(ctx, FACE.r, cx, cy, rx, ry);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx, cy - ry - 1, rx + 2, ry + 1);
  ctx.clip();
  ellipse(ctx, FACE[colors[1]], cx, cy, rx, ry);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - rx - 1, cy, rx + 1, ry + 2);
  ctx.clip();
  ellipse(ctx, FACE[colors[3]], cx, cy, rx, ry);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx, cy, rx + 2, ry + 2);
  ctx.clip();
  ellipse(ctx, FACE[colors[2]], cx, cy, rx, ry);
  ctx.restore();
}

export function paintCardFace(ctx: Ctx, card: string): void {
  const p = parseCard(card);
  const cx = CARD_W / 2;
  const cy = CARD_H / 2;

  if (p.kind === "wild" || p.kind === "wild4") {
    base(ctx, WILD);
    quartered(ctx, cx, cy, 7, 11);
    if (p.kind === "wild4") {
      glyph(ctx, "+", 4, 5, 1, "#fff7ea");
      glyph(ctx, "4", 8, 5, 1, "#fff7ea");
      glyph(ctx, "+", 15, 24, 1, "#fff7ea");
      glyph(ctx, "4", 19, 24, 1, "#fff7ea");
      glyph(ctx, "+", 7, 12, 2, "#241b36");
      glyph(ctx, "4", 13, 12, 2, "#241b36");
      // the 4 only reads as a number at scale: give it a white edge
    }
    return;
  }

  const color = p.color!;
  const face = FACE[color];
  base(ctx, face);
  ellipse(ctx, PAPER, cx, cy, 7, 11);

  if (p.kind === "number") {
    const d = String(p.value);
    glyph(ctx, d, 4, 4, 1, PAPER);
    glyph(ctx, d, CARD_W - 7, CARD_H - 9, 1, PAPER);
    glyph(ctx, d, cx - 3, cy - 5, 2, face); // face colour on the white oval
    return;
  }
  if (p.kind === "draw2") {
    glyph(ctx, "+", 4, 4, 1, PAPER);
    glyph(ctx, "2", 8, 4, 1, PAPER);
    glyph(ctx, "+", CARD_W - 11, CARD_H - 9, 1, PAPER);
    glyph(ctx, "2", CARD_W - 7, CARD_H - 9, 1, PAPER);
    glyph(ctx, "+", cx - 6, cy - 5, 2, face);
    glyph(ctx, "2", cx + 1, cy - 5, 2, face);
    return;
  }
  if (p.kind === "skip") {
    ellipse(ctx, face, cx, cy, 5, 5);
    ellipse(ctx, PAPER, cx, cy, 3, 3);
    for (let i = -4; i <= 4; i++) rect(ctx, face, cx + i, cy + i, 2, 2);
    rect(ctx, PAPER, 4, 4, 1, 1);
    return;
  }
  // reverse: two arrows chasing each other
  const arrow = (x: number, y: number, up: boolean) => {
    rect(ctx, face, x + 1, y + (up ? 3 : 0), 3, 7);
    if (up) {
      rect(ctx, face, x, y + 3, 5, 1);
      rect(ctx, face, x + 1, y + 2, 3, 1);
      rect(ctx, face, x + 2, y + 1, 1, 1);
    } else {
      rect(ctx, face, x, y + 6, 5, 1);
      rect(ctx, face, x + 1, y + 7, 3, 1);
      rect(ctx, face, x + 2, y + 8, 1, 1);
    }
  };
  arrow(cx - 6, cy - 5, true);
  arrow(cx + 1, cy - 4, false);
  rect(ctx, PAPER, 4, 4, 1, 1);
}

export function paintCardBack(ctx: Ctx): void {
  rect(ctx, "#241b36", 1, 0, CARD_W - 2, CARD_H);
  rect(ctx, "#241b36", 0, 1, CARD_W, CARD_H - 2);
  rect(ctx, PAPER, 1, 1, CARD_W - 2, CARD_H - 2);
  rect(ctx, "#3a2d52", 3, 3, CARD_W - 6, CARD_H - 6);
  // a small pink diamond in the middle, and a trim
  ellipse(ctx, C.rose, CARD_W / 2, CARD_H / 2, 6, 9);
  ellipse(ctx, C.blossom, CARD_W / 2, CARD_H / 2, 4, 6);
  rect(ctx, "#3a2d52", CARD_W / 2 - 1, CARD_H / 2 - 3, 2, 6);
  rect(ctx, C.petal, CARD_W / 2 - 2, CARD_H / 2 - 1, 4, 2);
  rect(ctx, "#5a4876", 3, 3, CARD_W - 6, 1);
  rect(ctx, "#5a4876", 3, CARD_H - 4, CARD_W - 6, 1);
}

const cache = new Map<string, string>();

function toUrl(key: string, paint: (ctx: Ctx) => void): string {
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  paint(canvas.getContext("2d")!);
  const url = canvas.toDataURL("image/png");
  cache.set(key, url);
  return url;
}

export const cardFaceUrl = (card: string) => toUrl(`face-${card}`, (ctx) => paintCardFace(ctx, card));
export const cardBackUrl = () => toUrl("back", paintCardBack);
