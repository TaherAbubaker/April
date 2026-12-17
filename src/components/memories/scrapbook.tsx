"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Camera, NotebookPen, RotateCcw, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ComingSoon } from "@/components/ui/coming-soon";
import { Card, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";
import { sfx } from "@/features/arcade/sfx";
import { MAX_PHOTOS } from "@/features/memories/photo";
import { uploadPhotos } from "./photo-upload";
import { gameName } from "@/features/progression/overview";
import { MOODS, memoryTitle, SUGGESTION_WORDS, type Mood, type Scrapbook } from "@/features/memories/types";
import type { TimelineEvent } from "@/features/memories/timeline";
import { LuckyNap } from "./lucky-nap";
import type { CatalogRow, EarnedRow } from "@/features/memories/trophies";
import { TimelineView } from "./timeline-view";
import { TrophyShelf } from "./trophy-shelf";
import { MemoryCard, MOOD_ICONS } from "./memory-card";

const TABS = ["Scrapbook", "Timeline", "Trophies", "Capsules"] as const;
type Tab = (typeof TABS)[number];

const LATER: Record<"Capsules", { summary: string; planned: string[] }> = {
  Capsules: { summary: "Letters and photos sealed until a day you choose.", planned: ["Sealed for both of you", "Opens on its day, together", "Kept as a memory"] },
};

export function ScrapbookView({ data, timeline, trophies, names, meId, roomId, partnerName }: { data: Scrapbook; timeline: { events: TimelineEvent[]; nowIso: string }; trophies: { catalog: CatalogRow[]; earned: EarnedRow[] }; names: Record<string, string>; meId: string; roomId: string; partnerName: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("Scrapbook");
  const [writing, setWriting] = useState(false);
  const [showRemoved, setShowRemoved] = useState(false);
  const reduce = useReducedMotion();

  const live = data.memories.filter((m) => !m.deletedAt);
  const removed = data.memories.filter((m) => m.deletedAt);
  const pinned = live.filter((m) => m.pinned);
  const rest = live.filter((m) => !m.pinned);

  const run = async (fn: string, args: Record<string, unknown>) => {
    await createClient().rpc(fn, args);
    router.refresh();
  };
  const keep = async (id: string) => {
    sfx.shutter();
    await run("memory_keep", { p_match: id });
  };

  return (
    <div>
      <div role="tablist" aria-label="Memories" className="mb-5 flex gap-1 overflow-x-auto rounded-lg bg-linen/60 p-1">
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn("shrink-0 rounded-md px-4 py-2 text-sm font-bold transition-colors", tab === t ? "bg-paper text-ink shadow-soft" : "text-ink-soft hover:text-ink")}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "Timeline" ? (
        <TimelineView events={timeline.events} nowIso={timeline.nowIso} memories={data.memories} names={names} />
      ) : tab === "Trophies" ? (
        <TrophyShelf catalog={trophies.catalog} earned={trophies.earned} names={names} />
      ) : tab !== "Scrapbook" ? (
        <ComingSoon milestone={8} summary={LATER.Capsules.summary} planned={LATER.Capsules.planned} />
      ) : (
        <div className="space-y-6">
          {data.suggestions.length ? (
            <Card className="border-sun/60 bg-sun/15">
              <CardTitle className="flex items-center gap-2 text-base">
                <Camera size={17} aria-hidden="true" className="text-rose" /> Maybe keep
              </CardTitle>
              <ul className="mt-3 space-y-2">
                {data.suggestions.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-paper px-3 py-2">
                    <span className="text-sm text-ink">
                      <span className="font-semibold">{gameName(s.game)}</span> · <span className="text-ink-soft">{SUGGESTION_WORDS[s.reason] ?? "A moment worth keeping"}</span>
                    </span>
                    <span className="flex gap-1.5">
                      <Button className="px-3 py-1.5 text-sm" onClick={() => void keep(s.sourceId)}>Keep it</Button>
                      <Button variant="ghost" className="px-2 py-1.5 text-sm" aria-label="Not now" onClick={() => void run("memory_suggestion_dismiss", { p_id: s.id })}>
                        <X size={16} aria-hidden="true" />
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-soft">
              {live.length ? `${live.length} ${live.length === 1 ? "page" : "pages"} so far` : "Nothing kept yet"}
            </p>
            <Button variant="soft" onClick={() => setWriting((w) => !w)} aria-expanded={writing}>
              <NotebookPen size={16} aria-hidden="true" /> Write a note
            </Button>
          </div>

          <AnimatePresence initial={false}>
            {writing ? (
              <motion.div initial={reduce ? false : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                <NoteForm roomId={roomId} onDone={() => { setWriting(false); router.refresh(); }} />
              </motion.div>
            ) : null}
          </AnimatePresence>

          {live.length === 0 ? (
            <Card className="flex flex-col items-center gap-3 py-10 text-center">
              <LuckyNap size={8} />
              <p className="font-display text-xl font-semibold text-ink">Lucky is guarding this page.</p>
              <p className="max-w-sm text-sm text-ink-soft">
                When a game ends, tap the little camera to keep it here. Or write a note about anything you never want to forget.
              </p>
            </Card>
          ) : (
            <>
              {pinned.length ? (
                <section aria-label="Pinned">
                  <h2 className="mb-3 font-pixel text-sm uppercase tracking-widest text-rose">Pinned</h2>
                  <Grid>{pinned.map((m, i) => <MemoryCard key={m.id} memory={m} meId={meId} partnerName={partnerName} index={i} />)}</Grid>
                </section>
              ) : null}
              <section aria-label="All pages">
                {pinned.length ? <h2 className="mb-3 font-pixel text-sm uppercase tracking-widest text-ink-faint">Everything else</h2> : null}
                <Grid>{rest.map((m, i) => <MemoryCard key={m.id} memory={m} meId={meId} partnerName={partnerName} index={i + pinned.length} />)}</Grid>
              </section>
              <div className="flex items-end gap-3 pt-2 text-sm text-ink-faint">
                <LuckyNap size={4} /> <span>Lucky keeps watch over your pages.</span>
              </div>
            </>
          )}

          {removed.length ? (
            <section aria-label="Recently removed" className="border-t border-linen pt-4">
              <button onClick={() => setShowRemoved((v) => !v)} aria-expanded={showRemoved} className="text-sm font-bold text-ink-soft hover:text-ink">
                Recently removed ({removed.length})
              </button>
              {showRemoved ? (
                <ul className="mt-3 space-y-2">
                  {removed.map((m) => (
                    <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-paper px-3 py-2 text-sm">
                      <span>
                        <span className="font-semibold text-ink">{memoryTitle(m)}</span>{" "}
                        <span className="text-ink-faint">· tucked away, {m.daysLeft} days left</span>
                      </span>
                      <Button variant="soft" className="px-3 py-1.5 text-sm" onClick={() => void run("memory_restore", { p_memory: m.id })}>
                        <RotateCcw size={14} aria-hidden="true" /> Bring it back
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{children}</div>;
}

function NoteForm({ roomId, onDone }: { roomId: string; onDone: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [when, setWhen] = useState("");
  const [mood, setMood] = useState<Mood | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { data: id, error: err } = await createClient().rpc("memory_note", { p_title: title, p_caption: text || null, p_mood: mood, p_when: when || null });
    if (!err && typeof id === "string" && files.length) {
      const out = await uploadPhotos(roomId, id, files, MAX_PHOTOS);
      if (out.notes.length) window.alert(`Your note is kept, but:\n${out.notes.join("\n")}`);
    }
    setBusy(false);
    if (err) return setError(err.message.includes("future_date") ? "That day hasn't happened yet." : "Give it a short title first.");
    sfx.pop();
    onDone();
  };

  return (
    <Card>
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-sm font-semibold text-ink">
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} required className="mt-1 w-full rounded-md border border-linen bg-cream px-3 py-2 font-normal" placeholder="The night we stayed up too late" />
        </label>
        <label className="block text-sm font-semibold text-ink">
          What happened? <span className="font-normal text-ink-faint">(your voice, you can add hers later)</span>
          <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={280} rows={3} className="mt-1 w-full rounded-md border border-linen bg-cream px-3 py-2 font-normal" />
        </label>
        <label className="block text-sm font-semibold text-ink">
          Photos <span className="font-normal text-ink-faint">(up to {MAX_PHOTOS}, 8 MB each)</span>
          <input type="file" accept="image/*" multiple onChange={(e) => setFiles([...(e.target.files ?? [])].slice(0, MAX_PHOTOS))} className="mt-1 block w-full text-sm font-normal" />
        </label>
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-sm font-semibold text-ink">
            Which day?
            <input type="date" value={when} onChange={(e) => setWhen(e.target.value)} className="ml-2 rounded-md border border-linen bg-cream px-2 py-1.5 font-normal" />
          </label>
          <MoodPicker value={mood} onChange={setMood} />
        </div>
        {error ? <p role="alert" className="text-sm font-semibold text-danger">{error}</p> : null}
        <Button type="submit" disabled={busy || !title.trim()}>{busy && files.length ? "Developing…" : "Keep this note"}</Button>
      </form>
    </Card>
  );
}

export function MoodPicker({ value, onChange }: { value: Mood | null; onChange: (m: Mood | null) => void }) {
  return (
    <div role="group" aria-label="How it felt" className="flex gap-1">
      {MOODS.map((m) => {
        const Icon = MOOD_ICONS[m.key];
        const on = value === m.key;
        return (
          <button key={m.key} type="button" aria-pressed={on} aria-label={m.label} title={m.label} onClick={() => onChange(on ? null : m.key)} className={cn("grid size-9 place-items-center rounded-full border transition-colors", on ? "border-rose bg-petal text-rose" : "border-linen text-ink-faint hover:text-ink")}>
            <Icon size={16} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
