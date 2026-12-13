export interface GifResult { id: string; url: string; preview: string; title: string; w: number; h: number }

const OK = /^https:\/\/(media[0-9]*|i)\.giphy\.com\//;

/** Reduces GIPHY's response to what the picker needs, dropping anything not served from GIPHY's media hosts. */
export function mapGiphy(json: unknown): GifResult[] {
  const rows = (json as { data?: unknown[] } | null)?.data;
  if (!Array.isArray(rows)) return [];
  const out: GifResult[] = [];
  for (const r of rows) {
    const row = r as { id?: string; title?: string; images?: Record<string, { url?: string; width?: string; height?: string }> };
    const full = row.images?.fixed_height ?? row.images?.original;
    const small = row.images?.fixed_width_small ?? row.images?.fixed_height_small ?? full;
    if (!row.id || !full?.url || !small?.url || !OK.test(full.url) || !OK.test(small.url)) continue;
    out.push({ id: row.id, url: full.url.split("?")[0], preview: small.url.split("?")[0], title: String(row.title ?? "").slice(0, 80), w: Number(full.width) || 200, h: Number(full.height) || 200 });
  }
  return out;
}
