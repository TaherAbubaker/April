"use client";

import { Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { KindIcon } from "@/components/calendar/kind-icon";
import { EVENT_KINDS, type CalendarEvent, type EventKind } from "@/features/calendar/dates";
import { KINDS } from "@/features/calendar/kinds";

export interface EditorValue {
  id: string | null;
  title: string;
  kind: EventKind;
  date: string;
  time: string;
  yearly: boolean;
  note: string;
  remindDays: number;
}

export function blankEditor(date: string): EditorValue {
  return { id: null, title: "", kind: "event", date, time: "", yearly: false, note: "", remindDays: 3 };
}

export function editorFrom(e: CalendarEvent): EditorValue {
  return { id: e.id, title: e.title, kind: e.kind, date: e.date, time: e.time ?? "", yearly: e.yearly, note: e.note ?? "", remindDays: e.remindDays };
}

const REMIND = [
  { v: 0, label: "On the day" },
  { v: 1, label: "1 day before" },
  { v: 3, label: "3 days before" },
  { v: 7, label: "A week before" },
  { v: 14, label: "2 weeks before" },
];

const INPUT = "w-full rounded-lg border border-linen-deep bg-paper px-3 py-2.5 outline-none focus:border-blossom";

export function EventEditor({ initial, busy, error, onSave, onDelete, onClose }: {
  initial: EditorValue;
  busy: boolean;
  error: string | null;
  onSave(v: EditorValue): void;
  onDelete?(): void;
  onClose(): void;
}) {
  const [v, setV] = useState(initial);
  const titleRef = useRef<HTMLInputElement>(null);
  const forced = v.kind === "birthday" || v.kind === "anniversary";

  useEffect(() => {
    titleRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label={v.id ? "Edit date" : "Add a date"}
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-linen-deep bg-paper p-5 shadow-soft sm:rounded-2xl"
        onSubmit={(e) => {
          e.preventDefault();
          if (v.title.trim() && v.date) onSave(v);
        }}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">{v.id ? "Edit date" : "Add a date"}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 text-ink-soft hover:bg-linen/70">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4">
          <div role="radiogroup" aria-label="Kind" className="grid grid-cols-5 gap-1.5">
            {EVENT_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={v.kind === k}
                onClick={() => setV({ ...v, kind: k, yearly: k === "birthday" || k === "anniversary" ? true : v.yearly })}
                className={`flex flex-col items-center gap-1 rounded-lg border-2 px-1 py-2 text-[0.7rem] font-bold transition-colors ${v.kind === k ? "border-rose bg-petal text-rose-deep" : "border-linen-deep bg-paper text-ink-soft hover:border-blossom"}`}
              >
                <KindIcon kind={k} size={26} />
                {KINDS[k].label}
              </button>
            ))}
          </div>

          <label className="block">
            <span className="mb-1 block text-sm font-bold text-ink-soft">What is it?</span>
            <input ref={titleRef} className={INPUT} value={v.title} maxLength={80} placeholder={v.kind === "birthday" ? "Dua's birthday" : v.kind === "anniversary" ? "Our anniversary" : "Dinner at the new place"} onChange={(e) => setV({ ...v, title: e.target.value })} required />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-sm font-bold text-ink-soft">Date</span>
              <input type="date" className={INPUT} value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} required />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-bold text-ink-soft">Time (optional)</span>
              <input type="time" className={INPUT} value={v.time} onChange={(e) => setV({ ...v, time: e.target.value })} />
            </label>
          </div>

          <label className={`flex items-center gap-2 text-sm font-bold ${forced ? "text-ink-faint" : "cursor-pointer text-ink-soft"}`}>
            <input type="checkbox" className="size-4 accent-rose" checked={forced || v.yearly} disabled={forced} onChange={(e) => setV({ ...v, yearly: e.target.checked })} />
            Every year{forced ? " (always for this kind)" : ""}
          </label>

          <label className="block">
            <span className="mb-1 block text-sm font-bold text-ink-soft">Remind us</span>
            <select className={INPUT} value={v.remindDays} onChange={(e) => setV({ ...v, remindDays: Number(e.target.value) })}>
              {REMIND.map((r) => (
                <option key={r.v} value={r.v}>{r.label}</option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-sm font-bold text-ink-soft">A note (optional)</span>
            <textarea className={`${INPUT} min-h-20 resize-y`} value={v.note} maxLength={300} onChange={(e) => setV({ ...v, note: e.target.value })} placeholder="Gift idea, where we are going, anything…" />
          </label>

          {error ? <p role="alert" className="text-sm font-bold text-rose-deep">{error}</p> : null}

          <div className="flex items-center gap-3">
            <Button type="submit" disabled={busy || !v.title.trim() || !v.date}>{busy ? "Saving…" : "Save"}</Button>
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            {onDelete ? (
              <Button type="button" variant="ghost" className="ml-auto text-rose-deep" disabled={busy} onClick={onDelete}>
                <Trash2 size={16} aria-hidden="true" /> Delete
              </Button>
            ) : null}
          </div>
        </div>
      </form>
    </div>
  );
}
