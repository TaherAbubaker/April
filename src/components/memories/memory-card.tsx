"use client";

import { Droplet, Heart, Moon, Pin, Smile, Star, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { PageView } from "@/components/studio/page-view";
import { PixelArt } from "@/components/studio/pixel-art";
import { cn } from "@/lib/cn";
import { memoryHeadline, memoryTitle, niceDate, stampText, type Memory, type Mood } from "@/features/memories/types";

export const MOOD_ICONS: Record<Mood, LucideIcon> = { heart: Heart, star: Star, sleepy: Moon, silly: Smile, teary: Droplet };

const TAPES = ["bg-blossom/70", "bg-sky/70", "bg-sun/70", "bg-leaf/60"];

/** A pastel from the game's name, so every game keeps its own colour. */
export function tint(key: string): string {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${h} 70% 88%)`;
}

/** One page of the Scrapbook: a card on washi tape, a stamp, the headline and a taste of the captions. */
export function MemoryCard({ memory, meId, partnerName, index = 0, dimmed = false }: { memory: Memory; meId: string; partnerName: string; index?: number; dimmed?: boolean }) {
  const headline = memoryHeadline(memory, meId);
  const caption = memory.captions.find((c) => c.author === meId) ?? memory.captions[0];
  const MoodIcon = caption?.mood ? MOOD_ICONS[caption.mood] : null;
  const cover = memory.photos[0]?.thumbUrl ?? null;
  const tilt = ((index % 3) - 1) * 0.9;
  return (
    <Link
      href={`/memories/${memory.id}`}
      className={cn("group relative block rounded-lg bg-paper p-3 pt-5 shadow-soft ring-1 ring-linen transition-transform hover:-translate-y-0.5 hover:shadow-lift focus-visible:-translate-y-0.5", dimmed && "opacity-70")}
      style={{ transform: `rotate(${tilt}deg)` }}
    >
      <span aria-hidden="true" className={cn("absolute -top-2 left-1/2 h-4 w-16 -translate-x-1/2 -rotate-2 rounded-sm", TAPES[index % TAPES.length])} />
      {!cover && (memory.snapshot.art || memory.snapshot.page) ? (
        <div className="relative overflow-hidden rounded-md border-4 border-white bg-white p-1 shadow-sm">
          {memory.snapshot.art ? <PixelArt art={memory.snapshot.art} label={memoryTitle(memory)} className="mx-auto aspect-square max-h-44 w-full object-contain" /> : null}
          {memory.snapshot.page ? <PageView page={memory.snapshot.page} /> : null}
          <span className="absolute right-1.5 top-1.5 rotate-6 rounded-sm border-2 border-rose bg-paper/90 px-1.5 py-0.5 font-pixel text-[0.7rem] uppercase leading-none tracking-wide text-rose">
            {stampText(memory.stamp)}
          </span>
        </div>
      ) : cover ? (
        <div className="relative overflow-hidden rounded-md border-4 border-white bg-white shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed Storage link */}
          <img src={cover} alt="" className="april-develop aspect-[4/3] w-full object-cover" loading="lazy" />
          <span className="absolute right-1.5 top-1.5 rotate-6 rounded-sm border-2 border-rose bg-paper/90 px-1.5 py-0.5 font-pixel text-[0.7rem] uppercase leading-none tracking-wide text-rose">
            {stampText(memory.stamp)}
          </span>
          {memory.photos.length > 1 ? <span className="absolute bottom-1.5 right-1.5 rounded-full bg-ink/70 px-2 py-0.5 text-xs font-bold text-white">{memory.photos.length} photos</span> : null}
        </div>
      ) : (
        <div className="relative flex h-28 items-end overflow-hidden rounded-md p-2.5" style={{ background: `radial-gradient(circle at 20% 25%, rgba(255,255,255,.65) 0 6px, transparent 7px), radial-gradient(circle at 78% 62%, rgba(255,255,255,.5) 0 9px, transparent 10px), ${tint(memory.snapshot.game ?? memory.title ?? memory.kind)}` }}>
          <p className="font-pixel text-2xl leading-none text-ink">{memoryTitle(memory)}</p>
          <span className="absolute right-1.5 top-1.5 rotate-6 rounded-sm border-2 border-rose px-1.5 py-0.5 font-pixel text-[0.7rem] uppercase leading-none tracking-wide text-rose">
            {stampText(memory.stamp)}
          </span>
        </div>
      )}
      <div className="mt-2.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          {cover || memory.snapshot.art || memory.snapshot.page ? <p className="font-pixel text-base leading-none text-ink">{memoryTitle(memory)}</p> : null}
          {headline ? <p className="font-display text-base font-semibold leading-tight text-ink">{headline}</p> : null}
          <p className="text-xs text-ink-faint">{niceDate(memory.occurredAt)}</p>
        </div>
        {memory.pinned ? <Pin size={15} aria-label="Pinned" className="mt-0.5 shrink-0 fill-rose text-rose" /> : null}
      </div>
      {caption ? (
        <p className="mt-2 line-clamp-2 text-sm text-ink-soft">
          {MoodIcon ? <MoodIcon size={13} aria-hidden="true" className="mr-1 inline -translate-y-px text-rose" /> : null}
          “{caption.body}” <span className="text-ink-faint">· {caption.author === meId ? "you" : partnerName}</span>
        </p>
      ) : null}
    </Link>
  );
}
