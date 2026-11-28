/**
 * The reaction set shown in the emote wheel and in the speech bubbles above heads.
 * Each glyph is a 9x9 pixel grid so the Phaser room and the DOM wheel draw the very same picture.
 * Keys must match `world_bubble` in migration 0019.
 */
export const EMOTE_KEYS = ["heart", "smile", "laugh", "cry", "angry", "surprise", "question", "sleep"] as const;
export type EmoteKey = (typeof EMOTE_KEYS)[number];

export const EMOTE_GLYPH_SIZE = 9;
export const BUBBLE_MS = 4000;

export const EMOTE_COLORS: Record<string, string> = {
  r: "#d8584a",
  p: "#f7b6c4",
  y: "#f5c46b",
  Y: "#e0a24a",
  k: "#3b2c30",
  b: "#5f9bd1",
  w: "#ffffff",
  o: "#e9755a",
};

export interface EmoteDef {
  key: EmoteKey;
  label: string;
  glyph: readonly string[];
}

export const EMOTES: readonly EmoteDef[] = [
  { key: "heart", label: "Love", glyph: [
    ".........",
    ".rr...rr.",
    "rprrrrrrr",
    "rrrrrrrrr",
    "rrrrrrrrr",
    ".rrrrrrr.",
    "..rrrrr..",
    "...rrr...",
    "....r....",
  ] },
  { key: "smile", label: "Happy", glyph: [
    "..yyyyy..",
    ".yyyyyyy.",
    "yyykyykyy",
    "yyykyykyy",
    "yyyyyyyyy",
    "ykyyyyyky",
    "yykkkkkyy",
    ".yyyyyyy.",
    "..yyyyy..",
  ] },
  { key: "laugh", label: "Haha", glyph: [
    "..yyyyy..",
    ".yyyyyyy.",
    "ykkyyykky",
    "yyyyyyyyy",
    "ykkkkkkky",
    "yykrrrkyy",
    ".yykkkyy.",
    "..yyyyy..",
    ".........",
  ] },
  { key: "cry", label: "Sad", glyph: [
    "..yyyyy..",
    ".yyyyyyy.",
    "yykyyykyy",
    "yybyyybyy",
    "yybyyybyy",
    "yyyykyyyy",
    ".yykyykY.",
    "..yyyyy..",
    ".........",
  ] },
  { key: "angry", label: "Grr", glyph: [
    "..ooooo..",
    ".ooooooo.",
    "okkooookk",
    "ookoookoo",
    "ookoookoo",
    "ooooooooo",
    "ookkkkkoo",
    ".ooooooo.",
    "..ooooo..",
  ] },
  { key: "surprise", label: "Whoa", glyph: [
    "....r....",
    "...rrr...",
    "...rrr...",
    "...rrr...",
    "....r....",
    "....r....",
    ".........",
    "....r....",
    "...rrr...",
  ] },
  { key: "question", label: "Huh?", glyph: [
    "..bbbbb..",
    ".bbb.bbb.",
    ".bb...bb.",
    ".....bbb.",
    "....bbb..",
    "...bbb...",
    "...bb....",
    ".........",
    "...bb....",
  ] },
  { key: "sleep", label: "Sleepy", glyph: [
    ".bbbbbb..",
    ".....bb..",
    "....bb...",
    "...bb....",
    ".bbbbbb..",
    ".......b.",
    "......bbb",
    ".......b.",
    ".........",
  ] },
];

export function isEmoteKey(v: unknown): v is EmoteKey {
  return typeof v === "string" && (EMOTE_KEYS as readonly string[]).includes(v);
}

/** Runs of same-coloured pixels, for drawing a glyph as compact SVG rects. */
export function glyphRects(glyph: readonly string[], palette: Record<string, string> = EMOTE_COLORS): Array<{ x: number; y: number; w: number; color: string }> {
  const out: Array<{ x: number; y: number; w: number; color: string }> = [];
  glyph.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      const color = palette[ch];
      if (!color) {
        x += 1;
        continue;
      }
      let w = 1;
      while (x + w < row.length && row[x + w] === ch) w += 1;
      out.push({ x, y, w, color });
      x += w;
    }
  });
  return out;
}
