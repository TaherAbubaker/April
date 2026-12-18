"use client";

import { Lock, PackageOpen, Sparkles, Unlock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/cn";
import {
  MAX_NOTES,
  NOTE_LIMIT,
  TITLE_LIMIT,
  whenText,
  type Capsule,
} from "@/features/memories/capsules";
import { niceDate } from "@/features/memories/types";

interface Props {
  capsules: Capsule[];
  names: Record<string, string>;
  meId: string;
  /** Today's UTC day (yyyy-mm-dd), decided on the server. */
  today: string;
  busy: boolean;
  note: string | null;
  onCreate(title: string, unlockOn: string): Promise<boolean>;
  onAdd(id: string, body: string): Promise<boolean>;
  onOpen(id: string): Promise<boolean>;
}

const FIELD = "w-full rounded-md border border-linen-deep bg-cream px-3 py-2 text-ink placeholder:text-ink-faint focus:border-blossom focus:outline-none";
const BTN = "inline-flex items-center gap-1.5 rounded-full bg-rose px-4 py-2 text-sm font-bold text-white shadow-soft transition-colors hover:bg-rose-deep disabled:opacity-50";

function tomorrow(today: string): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** The capsule shelf: write something now, seal it, open it together on the day. */
export function CapsulePanel({ capsules, names, meId, today, busy, note, onCreate, onAdd, onOpen }: Props) {
  const [creating, setCreating] = useState(capsules.length === 0);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [writing, setWriting] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [sealed, setSealed] = useState<string | null>(null); // id of the capsule that just received a note
  const [ceremony, setCeremony] = useState<{ id: string; at: number } | null>(null);
  const who = (id: string | null) => (id === meId ? "You" : (id && names[id]) || "Your person");

  const opening = ceremony ? capsules.find((c) => c.id === ceremony.id && c.state === "opened") : null;

  if (ceremony && opening) {
    const total = opening.items.length;
    const i = Math.min(ceremony.at, Math.max(0, total - 1));
    const item = opening.items[i];
    return (
      <div className="mt-3 text-center">
        <p className="font-pixel text-2xl text-rose">{opening.title}</p>
        {total === 0 ? (
          <p className="mt-4 text-ink-soft">Nothing was written in this one. The wait was the gift.</p>
        ) : (
          <div key={i} className="april-develop mx-auto mt-4 max-w-md rounded-xl bg-cream p-5 text-left shadow-soft ring-1 ring-linen-deep">
            <p className="text-xs font-bold uppercase tracking-wide text-ink-faint">
              Note {i + 1} of {total} · from {who(item.author)}
            </p>
            <p className="mt-2 whitespace-pre-wrap font-display text-lg leading-snug text-ink">{item.body}</p>
          </div>
        )}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {i < total - 1 ? (
            <button type="button" className={BTN} onClick={() => setCeremony({ id: opening.id, at: i + 1 })}>
              Next note
            </button>
          ) : (
            <>
              {opening.memoryId ? (
                <Link href={`/memories/${opening.memoryId}`} className={BTN}>
                  <Sparkles size={16} aria-hidden="true" /> It&apos;s in your scrapbook now
                </Link>
              ) : null}
              <button type="button" className="rounded-full border border-linen-deep bg-paper px-4 py-2 text-sm font-bold text-ink-soft hover:bg-petal" onClick={() => setCeremony(null)}>
                Close the capsule
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mt-3 space-y-3">
      {note ? (
        <p role="status" className="rounded-md bg-petal px-3 py-2 text-sm font-bold text-rose-deep">
          {note}
        </p>
      ) : null}

      <ul className="space-y-3">
        {capsules.map((c) => (
          <li key={c.id} className={cn("rounded-lg border p-3", c.state === "ready" ? "border-sun bg-sun/15" : "border-linen-deep bg-cream/60")}>
            <div className="flex items-start gap-3">
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", c.state === "ready" ? "bg-sun/50 text-ink" : c.state === "opened" ? "bg-leaf/30 text-ink" : "bg-petal text-rose-deep")}>
                {c.state === "opened" ? <PackageOpen size={20} aria-hidden="true" /> : c.state === "ready" ? <Unlock size={20} aria-hidden="true" /> : <Lock size={20} aria-hidden="true" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-lg font-semibold leading-tight">{c.title}</p>
                <p className="text-sm text-ink-soft">
                  {whenText(c)} · {niceDate(c.unlockOn)}
                </p>
                <p className="text-xs text-ink-faint">
                  {c.notes} {c.notes === 1 ? "note" : "notes"} inside
                  {c.state !== "opened" ? ` · ${c.mine} from you` : ""}
                </p>
              </div>
            </div>

            {c.state === "ready" ? (
              <button type="button" className={cn(BTN, "mt-3")} disabled={busy} onClick={async () => (await onOpen(c.id)) && setCeremony({ id: c.id, at: 0 })}>
                <Unlock size={16} aria-hidden="true" /> Open it
              </button>
            ) : null}

            {c.state === "opened" ? (
              <button type="button" className="mt-3 rounded-full border border-linen-deep bg-paper px-3 py-1.5 text-sm font-bold text-ink-soft hover:bg-petal" onClick={() => setCeremony({ id: c.id, at: 0 })}>
                Read it again
              </button>
            ) : null}

            {c.state === "sealed" ? (
              writing === c.id ? (
                <div className="mt-3 space-y-2">
                  <label className="block text-sm font-bold" htmlFor={`note-${c.id}`}>
                    Your note
                  </label>
                  <textarea id={`note-${c.id}`} className={cn(FIELD, "min-h-28")} maxLength={NOTE_LIMIT} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write to who you'll be by then…" />
                  <p className="text-xs text-ink-faint">Once it&apos;s sealed in, nobody can read it again until the day, not even you.</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className={BTN}
                      disabled={busy || !body.trim()}
                      onClick={async () => {
                        if (await onAdd(c.id, body)) {
                          setBody("");
                          setWriting(null);
                          setSealed(c.id);
                        }
                      }}
                    >
                      <Lock size={16} aria-hidden="true" /> Seal it in
                    </button>
                    <button type="button" className="text-sm font-bold text-ink-soft underline" onClick={() => { setWriting(null); setBody(""); }}>
                      Not yet
                    </button>
                    <span className="ml-auto text-xs text-ink-faint">{body.length}/{NOTE_LIMIT}</span>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button type="button" className={BTN} disabled={c.notes >= MAX_NOTES} onClick={() => { setWriting(c.id); setSealed(null); }}>
                    Write a note
                  </button>
                  {sealed === c.id ? <span className="text-sm font-bold text-leaf-dark">Sealed in.</span> : null}
                </div>
              )
            ) : null}
          </li>
        ))}
      </ul>

      {creating ? (
        <form
          className="space-y-2 rounded-lg border border-dashed border-blossom p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await onCreate(title, date)) {
              setTitle("");
              setDate("");
              setCreating(false);
            }
          }}
        >
          <p className="font-display text-lg font-semibold">A new capsule</p>
          <label className="block text-sm font-bold" htmlFor="cap-title">Name</label>
          <input id="cap-title" className={FIELD} maxLength={TITLE_LIMIT} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Letters for our anniversary" />
          <label className="block text-sm font-bold" htmlFor="cap-date">Opens on</label>
          <input id="cap-date" type="date" className={FIELD} min={tomorrow(today)} value={date} onChange={(e) => setDate(e.target.value)} />
          <p className="text-xs text-ink-faint">It opens at the start of that day (UTC), for both of you at once.</p>
          <div className="flex gap-2">
            <button type="submit" className={BTN} disabled={busy || !title.trim() || !date}>
              Make the capsule
            </button>
            {capsules.length ? (
              <button type="button" className="text-sm font-bold text-ink-soft underline" onClick={() => setCreating(false)}>
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      ) : (
        <button type="button" className="rounded-full border border-linen-deep bg-paper px-4 py-2 text-sm font-bold text-ink-soft hover:bg-petal" onClick={() => setCreating(true)}>
          New capsule
        </button>
      )}
    </div>
  );
}
