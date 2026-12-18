"use client";

import { HEX } from "@/features/studio/palette";
import type { PageData } from "@/features/studio/types";
import { cn } from "@/lib/cn";
import { PixelArt } from "./pixel-art";

/** Width of a placed picture as a share of the page: stickers and drawings scale from the same unit. */
export const itemWidthPct = (w: number, s: number): number => w * s * 0.8;

/** A scrapbook page: a coloured sheet with stickers and little notes placed on it (percentages, centred). */
export function PageView({ page, className }: { page: PageData; className?: string }) {
  return (
    <div className={cn("@container relative aspect-[4/3] w-full overflow-hidden rounded-md", className)} style={{ background: HEX[page.bg] ?? "#fff8ee" }}>
      {page.items.map((it, i) => (
        <PixelArt
          key={`${it.id}:${i}`}
          art={it.art}
          className="absolute aspect-square -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${it.x}%`, top: `${it.y}%`, width: `${itemWidthPct(it.art.w, it.s)}%` }}
        />
      ))}
      {page.notes.map((n, i) => (
        <span
          key={i}
          className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-sm bg-paper/90 px-[1.5cqw] py-[0.5cqw] font-pixel leading-none text-ink shadow-sm"
          style={{ left: `${n.x}%`, top: `${n.y}%`, fontSize: "4.2cqw" }}
        >
          {n.t}
        </span>
      ))}
    </div>
  );
}
