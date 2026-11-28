/** Speech bubble textures for emotes: a cream pixel bubble with a small tail and the 9x9 glyph inside. */
import { EMOTES, EMOTE_COLORS, type EmoteKey } from "../emotes";
import { C, rect, type Ctx } from "./palette";

export const BUBBLE_SIZE = { width: 15, height: 15 };

export function paintBubble(ctx: Ctx, key: EmoteKey): void {
  const ink = C.ink;
  // body 15 x 13 with cut corners
  rect(ctx, ink, 2, 0, 11, 1);
  rect(ctx, ink, 2, 12, 11, 1);
  rect(ctx, ink, 0, 2, 1, 9);
  rect(ctx, ink, 14, 2, 1, 9);
  rect(ctx, ink, 1, 1, 1, 1);
  rect(ctx, ink, 13, 1, 1, 1);
  rect(ctx, ink, 1, 11, 1, 1);
  rect(ctx, ink, 13, 11, 1, 1);
  rect(ctx, C.cream, 2, 1, 11, 11);
  rect(ctx, C.cream, 1, 2, 13, 9);
  rect(ctx, C.linen, 2, 11, 11, 1); // soft shade along the bottom
  // tail
  rect(ctx, ink, 6, 13, 1, 1);
  rect(ctx, ink, 8, 13, 1, 1);
  rect(ctx, C.cream, 7, 12, 1, 2);
  rect(ctx, ink, 7, 14, 1, 1);
  rect(ctx, C.cream, 7, 13, 1, 1);

  const def = EMOTES.find((e) => e.key === key);
  if (!def) return;
  def.glyph.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = EMOTE_COLORS[row[x]];
      if (color) rect(ctx, color, 3 + x, 2 + y, 1, 1);
    }
  });
}
