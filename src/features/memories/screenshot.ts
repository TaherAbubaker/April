/** A picture of the game screen, taken in the browser when a game is kept. Best effort: no picture is better than a broken Keep. */
import { toJpeg } from "html-to-image";

const MAX_EDGE = 1000;

/** Returns a JPEG of the nearest game screen above `from`, or null if the browser would not draw it. */
export async function captureGameScreen(from: Element): Promise<File | null> {
  try {
    const el = from.closest("[data-game-screen]");
    if (!(el instanceof HTMLElement) || !el.clientWidth) return null;
    const ratio = Math.min(1, MAX_EDGE / Math.max(el.clientWidth, el.clientHeight));
    const work = toJpeg(el, {
      quality: 0.82,
      pixelRatio: ratio,
      backgroundColor: "#241b36",
      // the result panel and the buttons are not part of the memory
      filter: (node) => !(node instanceof HTMLElement && node.dataset.noshot !== undefined),
    });
    const url = await Promise.race([work, new Promise<null>((r) => setTimeout(() => r(null), 5000))]);
    if (!url) return null;
    const blob = await (await fetch(url)).blob();
    if (blob.size < 2000 || blob.size > 6 * 1024 * 1024) return null;
    return new File([blob], "game.jpg", { type: "image/jpeg" });
  } catch {
    return null;
  }
}
