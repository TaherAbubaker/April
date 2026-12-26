/** Photo rules shared by the browser and the tests. The database enforces the same limits. */
export const BUCKET = "memory-photos";
export const MAX_PHOTOS = 4;
export const MAX_PICK_BYTES = 8 * 1024 * 1024;
export const FULL_EDGE = 2000;
export const THUMB_EDGE = 480;
const OK_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

/** Scale to fit a square of `max` pixels, never enlarging. */
export function fitWithin(w: number, h: number, max: number): { width: number; height: number } {
  const k = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

/** A friendly reason a picked file cannot be used, or null if it is fine. */
export function pickProblem(file: { size: number; type: string }): string | null {
  if (!OK_TYPES.includes(file.type)) return "That doesn't look like a picture.";
  if (file.size > MAX_PICK_BYTES) return "That one is over 8 MB. Pick a smaller picture.";
  return null;
}

export function photoPaths(roomId: string, memoryId: string, name: string): { path: string; thumb: string } {
  return { path: `${roomId}/${memoryId}/${name}.jpg`, thumb: `${roomId}/${memoryId}/${name}_t.jpg` };
}

export interface PreparedPhoto { full: Blob; thumb: Blob; width: number; height: number }

const toJpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/jpeg", quality));

/**
 * Resize in the browser and re-encode as JPEG. Re-encoding drops the picture's hidden data
 * (where it was taken, which phone), and keeps uploads small.
 */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const draw = async (edge: number, quality: number) => {
      const { width, height } = fitWithin(bitmap.width, bitmap.height, edge);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(bitmap, 0, 0, width, height);
      return { blob: await toJpeg(canvas, quality), width, height };
    };
    const full = await draw(FULL_EDGE, 0.85);
    const thumb = await draw(THUMB_EDGE, 0.8);
    return { full: full.blob, thumb: thumb.blob, width: full.width, height: full.height };
  } finally {
    bitmap.close();
  }
}

/** One resized JPEG for a game photo (smaller than a memory photo; it is deleted after its round). */
export async function prepareQuestionPhoto(file: File, edge = 1280): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, edge);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    return await toJpeg(canvas, 0.8);
  } finally {
    bitmap.close();
  }
}
