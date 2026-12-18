"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { STAMPS, STAMP_GLYPH, type Creation, type PostcardData, type PostcardStamp } from "@/features/studio/types";
import { isArt } from "@/features/studio/types";
import { cn } from "@/lib/cn";
import { PixelArt } from "./pixel-art";

export const FIELD = "w-full rounded-md border border-linen-deep bg-cream px-3 py-2 text-ink placeholder:text-ink-faint focus:border-blossom focus:outline-none";

/** The postcard itself: a picture on the left, a stamp and a message on the right. */
export function PostcardView({ card, className }: { card: PostcardData; className?: string }) {
  return (
    <div className={cn("flex gap-3 rounded-md border-4 border-white bg-cream p-3 shadow-soft", className)}>
      <PixelArt art={card.art} className="aspect-square w-2/5 shrink-0 rounded bg-paper" />
      <div className="relative min-w-0 flex-1 border-l border-dashed border-linen-deep pl-3">
        <span className="absolute right-0 top-0 grid size-9 place-items-center rounded-sm border-2 border-rose text-lg text-rose" aria-hidden="true">{STAMP_GLYPH[card.stamp]}</span>
        <p className="whitespace-pre-wrap pr-10 pt-1 font-display text-base leading-snug text-ink">{card.message}</p>
      </div>
    </div>
  );
}

interface Props {
  pictures: Creation[];
  busy: boolean;
  note: string | null;
  onSave: (title: string, data: { art_id: string; message: string; stamp: PostcardStamp }) => void;
  onCancel: () => void;
}

export function PostcardMaker({ pictures, busy, note, onSave, onCancel }: Props) {
  const finished = pictures.filter((p) => p.status === "finished" && isArt(p.data));
  const [art, setArt] = useState<string | null>(finished[0]?.id ?? null);
  const [message, setMessage] = useState("");
  const [stamp, setStamp] = useState<PostcardStamp>("heart");
  const [title, setTitle] = useState("");
  const chosen = finished.find((p) => p.id === art);
  return (
    <div className="space-y-4">
      {finished.length === 0 ? (
        <p className="rounded-lg bg-linen/60 p-4 text-sm text-ink-soft">A postcard needs a picture. Finish a drawing or a sticker first, then come back.</p>
      ) : (
        <>
          <div>
            <p className="text-sm font-bold">Picture</p>
            <ul className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Picture for the postcard">
              {finished.map((p) => (
                <li key={p.id}>
                  <button type="button" role="radio" aria-checked={art === p.id} aria-label={p.title} onClick={() => setArt(p.id)} className={cn("rounded-md border-2 bg-paper p-1", art === p.id ? "border-rose" : "border-linen-deep")}>
                    {isArt(p.data) ? <PixelArt art={p.data} className="size-16" /> : null}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <label className="text-sm font-bold" htmlFor="pc-msg">Message</label>
            <textarea id="pc-msg" className={cn(FIELD, "mt-1 min-h-24")} maxLength={280} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Wish you were here." />
            <p className="text-right text-xs text-ink-faint">{message.length}/280</p>
          </div>
          <div>
            <p className="text-sm font-bold">Stamp</p>
            <div className="mt-2 flex gap-2" role="radiogroup" aria-label="Stamp">
              {STAMPS.map((s) => (
                <button key={s} type="button" role="radio" aria-checked={stamp === s} aria-label={s} onClick={() => setStamp(s)} className={cn("grid size-10 place-items-center rounded-sm border-2 text-lg", stamp === s ? "border-rose bg-petal text-rose" : "border-linen-deep bg-paper text-ink-soft")}>
                  {STAMP_GLYPH[s]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="text-sm font-bold" htmlFor="pc-title">Name</label>
            <input id="pc-title" className={cn(FIELD, "mt-1")} maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Greetings from the other side of the screen" />
          </div>
          {chosen && isArt(chosen.data) && message.trim() ? <PostcardView card={{ art: chosen.data, message, stamp }} className="max-w-md" /> : null}
        </>
      )}
      {note ? <p role="status" className="rounded-md bg-petal px-3 py-2 text-sm font-bold text-rose-deep">{note}</p> : null}
      <div className="flex gap-2">
        <Button disabled={busy || !art || !message.trim() || !title.trim()} onClick={() => art && onSave(title, { art_id: art, message, stamp })}>Finish postcard</Button>
        <Button variant="ghost" onClick={onCancel}>Back</Button>
      </div>
    </div>
  );
}
