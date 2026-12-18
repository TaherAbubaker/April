"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { PALETTE } from "@/features/studio/palette";
import { isArt, type Creation, type PageData } from "@/features/studio/types";
import { cn } from "@/lib/cn";
import { PageView, itemWidthPct } from "./page-view";
import { FIELD } from "./postcard-maker";
import { PixelArt } from "./pixel-art";

type Sel = { t: "item"; i: number } | { t: "note"; i: number } | null;

interface Props {
  pictures: Creation[];
  initial: PageData;
  busy: boolean;
  note: string | null;
  onSave: (title: string, data: { bg: string; items: { id: string; x: number; y: number; s: number }[]; notes: PageData["notes"] }, finish: boolean) => void;
  onCancel: () => void;
  initialTitle: string;
}

/** Drop pictures and little notes on a page; drag them where you like. */
export function PageMaker({ pictures, initial, initialTitle, busy, note, onSave, onCancel }: Props) {
  const finished = pictures.filter((p) => p.status === "finished" && isArt(p.data));
  const [page, setPage] = useState<PageData>(initial);
  const [title, setTitle] = useState(initialTitle);
  const [sel, setSel] = useState<Sel>(null);
  const [text, setText] = useState("");
  const board = useRef<HTMLDivElement>(null);
  const drag = useRef<Sel>(null);

  const place = (e: React.PointerEvent) => {
    const d = drag.current;
    const r = board.current?.getBoundingClientRect();
    if (!d || !r) return;
    const x = Math.round(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)));
    const y = Math.round(Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100)));
    setPage((p) => d.t === "item" ? { ...p, items: p.items.map((it, i) => (i === d.i ? { ...it, x, y } : it)) } : { ...p, notes: p.notes.map((n, i) => (i === d.i ? { ...n, x, y } : n)) });
  };
  const grab = (s: Exclude<Sel, null>) => (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = s;
    setSel(s);
  };

  const addPicture = (c: Creation) => {
    if (!isArt(c.data) || page.items.length >= 12) return;
    setPage((p) => ({ ...p, items: [...p.items, { id: c.id, art: c.data as never, x: 50, y: 50, s: c.data && isArt(c.data) && c.data.w === 16 ? 2 : 1 }] }));
    setSel({ t: "item", i: page.items.length });
  };
  const addNote = () => {
    if (!text.trim() || page.notes.length >= 6) return;
    setPage((p) => ({ ...p, notes: [...p.notes, { t: text.trim().slice(0, 60), x: 50, y: 15 }] }));
    setText("");
    setSel({ t: "note", i: page.notes.length });
  };
  const resize = (d: number) => {
    if (sel?.t !== "item") return;
    setPage((p) => ({ ...p, items: p.items.map((it, i) => (i === sel.i ? { ...it, s: Math.min(4, Math.max(1, it.s + d)) } : it)) }));
  };
  const remove = () => {
    if (!sel) return;
    setPage((p) => (sel.t === "item" ? { ...p, items: p.items.filter((_, i) => i !== sel.i) } : { ...p, notes: p.notes.filter((_, i) => i !== sel.i) }));
    setSel(null);
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="text-sm font-bold" htmlFor="pg-title">Name</label>
        <input id="pg-title" className={cn(FIELD, "mt-1 max-w-md")} maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Our first winter" />
      </div>

      <div className="relative max-w-2xl touch-none select-none" ref={board} onPointerMove={place} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}>
        <PageView page={page} />
        {/* grab handles sit over the pictures and notes */}
        {page.items.map((it, i) => (
          <button
            key={`h${i}`}
            type="button"
            aria-label={`Move picture ${i + 1}`}
            onPointerDown={grab({ t: "item", i })}
            className={cn("absolute -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-sm active:cursor-grabbing", sel?.t === "item" && sel.i === i && "outline-2 outline-dashed outline-rose")}
            style={{ left: `${it.x}%`, top: `${it.y}%`, width: `${itemWidthPct(it.art.w, it.s)}%`, aspectRatio: "1" }}
          />
        ))}
        {page.notes.map((n, i) => (
          <button
            key={`n${i}`}
            type="button"
            aria-label={`Move note: ${n.t}`}
            onPointerDown={grab({ t: "note", i })}
            className={cn("absolute -translate-x-1/2 -translate-y-1/2 cursor-grab whitespace-nowrap rounded-sm px-2 py-1 text-transparent active:cursor-grabbing", sel?.t === "note" && sel.i === i && "outline-2 outline-dashed outline-rose")}
            style={{ left: `${n.x}%`, top: `${n.y}%`, fontSize: "clamp(10px, 2.4vw, 18px)" }}
          >
            {n.t}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold">Paper</span>
        {PALETTE.filter((p) => ["1", "4", "e", "9", "b", "7", "5", "3"].includes(p.key)).map((p) => (
          <button key={p.key} type="button" aria-label={`${p.name} paper`} aria-pressed={page.bg === p.key} onClick={() => setPage({ ...page, bg: p.key })} className={cn("size-7 rounded-md border-2", page.bg === p.key ? "border-ink" : "border-white")} style={{ background: p.hex }} />
        ))}
        {sel ? (
          <span className="ml-auto flex items-center gap-1">
            {sel.t === "item" ? (
              <>
                <button type="button" aria-label="Smaller" onClick={() => resize(-1)} className="grid size-8 place-items-center rounded-full border border-linen-deep bg-paper"><Minus size={14} aria-hidden="true" /></button>
                <button type="button" aria-label="Bigger" onClick={() => resize(1)} className="grid size-8 place-items-center rounded-full border border-linen-deep bg-paper"><Plus size={14} aria-hidden="true" /></button>
              </>
            ) : null}
            <button type="button" aria-label="Take it off the page" onClick={remove} className="grid size-8 place-items-center rounded-full border border-linen-deep bg-paper text-rose-deep"><Trash2 size={14} aria-hidden="true" /></button>
          </span>
        ) : null}
      </div>

      <div>
        <p className="text-sm font-bold">Add a picture ({page.items.length}/12)</p>
        {finished.length === 0 ? (
          <p className="mt-1 text-sm text-ink-soft">Finish a sticker or a drawing and it shows up here.</p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-2">
            {finished.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => addPicture(p)} aria-label={`Add ${p.title}`} className="rounded-md border border-linen-deep bg-paper p-1 hover:border-blossom disabled:opacity-50" disabled={page.items.length >= 12}>
                  {isArt(p.data) ? <PixelArt art={p.data} className="size-12" /> : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex max-w-md gap-2">
        <input className={FIELD} aria-label="A little note" maxLength={60} value={text} onChange={(e) => setText(e.target.value)} placeholder="A little note" onKeyDown={(e) => e.key === "Enter" && addNote()} />
        <Button variant="soft" onClick={addNote} disabled={!text.trim() || page.notes.length >= 6}>Add</Button>
      </div>

      {note ? <p role="status" className="rounded-md bg-petal px-3 py-2 text-sm font-bold text-rose-deep">{note}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy || !title.trim()} onClick={() => onSave(title, { bg: page.bg, items: page.items.map((i) => ({ id: i.id, x: i.x, y: i.y, s: i.s })), notes: page.notes }, true)}>Finish page</Button>
        <Button variant="soft" disabled={busy || !title.trim()} onClick={() => onSave(title, { bg: page.bg, items: page.items.map((i) => ({ id: i.id, x: i.x, y: i.y, s: i.s })), notes: page.notes }, false)}>Save for later</Button>
        <Button variant="ghost" onClick={onCancel}>Back</Button>
      </div>
    </div>
  );
}
