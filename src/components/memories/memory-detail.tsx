"use client";

import { ArrowLeft, Pin, PinOff, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";
import { sfx } from "@/features/arcade/sfx";
import { captionOf, memoryHeadline, memoryTitle, niceDate, type Memory, type Mood } from "@/features/memories/types";
import { BUCKET } from "@/features/memories/photo";
import { MemoryCard, MOOD_ICONS } from "./memory-card";
import { AddPhotos } from "./photo-upload";
import { MoodPicker } from "./scrapbook";

export function MemoryDetail({ memory, meId, roomId, partnerName }: { memory: Memory; meId: string; roomId: string; partnerName: string }) {
  const router = useRouter();
  const mine = captionOf(memory, meId);
  const hers = memory.captions.find((c) => c.author !== meId);
  const [text, setText] = useState(mine?.body ?? "");
  const [mood, setMood] = useState<Mood | null>(mine?.mood ?? null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const removed = memory.deletedAt !== null;

  const rpc = async (fn: string, args: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    const { error: err } = await createClient().rpc(fn, args);
    setBusy(false);
    if (err) setError("That didn't work. Try again in a moment.");
    else router.refresh();
    return !err;
  };

  const removePhoto = async (id: string) => {
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { data, error: err } = await supabase.rpc("memory_remove_photo", { p_photo: id });
    if (err) setError("That photo wouldn't come off. Try again in a moment.");
    else {
      if (Array.isArray(data) && data.length) await supabase.storage.from(BUCKET).remove(data as string[]);
      router.refresh();
    }
    setBusy(false);
  };

  const headline = memoryHeadline(memory, meId);
  const HerMood = hers?.mood ? MOOD_ICONS[hers.mood] : null;
  const dirty = text.trim() !== (mine?.body ?? "") || mood !== (mine?.mood ?? null);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/memories" className="inline-flex items-center gap-1.5 text-sm font-bold text-ink-soft hover:text-ink">
        <ArrowLeft size={15} aria-hidden="true" /> Scrapbook
      </Link>

      <div className="max-w-sm">
        <MemoryCard memory={{ ...memory, captions: [] }} meId={meId} partnerName={partnerName} dimmed={removed} />
      </div>
      <h1 className="sr-only">{memoryTitle(memory)}</h1>
      <p className="text-sm text-ink-soft">
        {headline ? `${headline} · ` : ""}{niceDate(memory.occurredAt)}
        {memory.snapshot.capsule ? (
          <>
            {" · "}
            <Link href="/museum" className="font-bold text-rose-deep underline">Read it on the capsule shelf</Link>
          </>
        ) : null}
      </p>

      {removed ? (
        <Card className="border-sun/60 bg-sun/15">
          <p className="font-semibold text-ink">Tucked away. {memory.daysLeft} days left to bring it back.</p>
          <Button className="mt-3" disabled={busy} onClick={() => void rpc("memory_restore", { p_memory: memory.id })}>
            <RotateCcw size={16} aria-hidden="true" /> Bring it back
          </Button>
        </Card>
      ) : null}

      {memory.photos.length || !removed ? (
        <Card>
          <CardTitle>Photos</CardTitle>
          {memory.photos.length ? (
            <ul className="mt-3 grid grid-cols-2 gap-3">
              {memory.photos.map((p) => (
                <li key={p.id} className="relative">
                  <a href={p.url ?? p.thumbUrl ?? "#"} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md border-4 border-white bg-white shadow-sm">
                    {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed Storage link */}
                    <img src={p.url ?? p.thumbUrl ?? ""} alt="A photo on this page" className="april-develop aspect-[4/3] w-full object-cover" />
                  </a>
                  {removed ? null : (
                    <button type="button" aria-label="Remove this photo" disabled={busy} onClick={() => void removePhoto(p.id)} className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-ink/70 text-white hover:bg-ink">
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink-faint">No photos yet. Pictures of the two of you belong here.</p>
          )}
          {removed ? null : <div className="mt-3"><AddPhotos roomId={roomId} memoryId={memory.id} have={memory.photos.length} onDone={() => router.refresh()} /></div>}
        </Card>
      ) : null}

      <Card>
        <CardTitle>Two voices</CardTitle>
        <div className="mt-4 space-y-4">
          <div>
            <p className="text-sm font-bold text-ink">You</p>
            {removed ? (
              <p className="mt-1 text-sm text-ink-soft">{mine?.body ?? "No caption."}</p>
            ) : (
              <>
                <textarea value={text} onChange={(e) => { setText(e.target.value); setSaved(false); }} maxLength={280} rows={3} aria-label="Your caption" placeholder="What do you want to remember about this?" className="mt-1 w-full rounded-md border border-linen bg-cream px-3 py-2" />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                  <MoodPicker value={mood} onChange={(m) => { setMood(m); setSaved(false); }} />
                  <Button
                    disabled={busy || !dirty}
                    onClick={async () => {
                      if (await rpc("memory_caption", { p_memory: memory.id, p_text: text, p_mood: mood })) { sfx.pop(); setSaved(true); }
                    }}
                  >
                    {saved ? "Saved" : "Save my caption"}
                  </Button>
                </div>
              </>
            )}
          </div>
          <div className="border-t border-linen pt-4">
            <p className="text-sm font-bold text-ink">{partnerName}</p>
            {hers ? (
              <p className="mt-1 text-ink-soft">
                {HerMood ? <HerMood size={14} aria-hidden="true" className="mr-1 inline -translate-y-px text-rose" /> : null}“{hers.body}”
              </p>
            ) : (
              <p className="mt-1 text-sm text-ink-faint">{partnerName} hasn&apos;t written anything yet. Their words appear here.</p>
            )}
          </div>
        </div>
      </Card>

      {removed ? null : (
        <div className="flex flex-wrap gap-2">
          <Button variant="soft" disabled={busy} onClick={() => void rpc("memory_pin", { p_memory: memory.id, p_pinned: !memory.pinned })}>
            {memory.pinned ? <PinOff size={16} aria-hidden="true" /> : <Pin size={16} aria-hidden="true" />}
            {memory.pinned ? "Unpin" : "Pin to the top"}
          </Button>
          {confirm ? (
            <span className="flex items-center gap-2 rounded-md bg-paper px-3 py-1.5 text-sm">
              Tuck it away for 30 days?
              <Button className="px-3 py-1 text-sm" disabled={busy} onClick={async () => { if (await rpc("memory_delete", { p_memory: memory.id })) router.push("/memories"); }}>Yes</Button>
              <Button variant="ghost" className="px-3 py-1 text-sm" onClick={() => setConfirm(false)}>No</Button>
            </span>
          ) : (
            <Button variant="ghost" onClick={() => setConfirm(true)}>
              <Trash2 size={16} aria-hidden="true" /> Remove
            </Button>
          )}
        </div>
      )}
      {error ? <p role="alert" className="text-sm font-semibold text-danger">{error}</p> : null}
    </div>
  );
}
