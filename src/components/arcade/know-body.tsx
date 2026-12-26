"use client";

import { Camera, Check, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { KpState } from "@/features/arcade/classics";
import { prepareQuestionPhoto } from "@/features/memories/photo";

/** Know Your Person. Your own questions first (typed, optional photo), then the deck. Photos are deleted as each round ends. */

const BUCKET = "kyp-photos";
interface Mine { id: string; prompt: string; options: string[]; answer: number; photo: string | null; used: boolean }

export function KnowBody({ match, me, partner, busy, act, supabase }: BodyProps<KpState>) {
  const s = match.state;
  const done = match.status !== "active";
  const cur = s.cur;
  const roomId = match.room_id;

  const [mine, setMine] = useState<Mine[]>([]);
  const [prompt, setPrompt] = useState("");
  const [opts, setOpts] = useState(["", "", ""]);
  const [right, setRight] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [url, setUrl] = useState<{ path: string; href: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const myCount = s.counts[me.id] ?? 0;

  useEffect(() => {
    let on = true;
    void supabase.rpc("kp_mine", { p_match: match.id }).then(({ data }) => {
      if (on && Array.isArray(data)) setMine(data as Mine[]);
    });
    return () => { on = false; };
  }, [supabase, match.id, myCount]);

  const photoPath = cur?.photo ?? null;
  useEffect(() => {
    if (!photoPath) return;
    let on = true;
    void supabase.storage.from(BUCKET).createSignedUrls([photoPath], 600).then(({ data }) => {
      const href = data?.[0]?.signedUrl;
      if (on && href) setUrl({ path: photoPath, href });
    });
    return () => { on = false; };
  }, [supabase, photoPath]);

  // Once the game is over, sweep anything left in storage for this match.
  useEffect(() => {
    if (!done || !roomId) return;
    void supabase.storage.from(BUCKET).list(`${roomId}/${match.id}`).then(({ data }) => {
      const names = (data ?? []).map((f) => `${roomId}/${match.id}/${f.name}`);
      if (names.length) void supabase.storage.from(BUCKET).remove(names).then(() => undefined);
    });
  }, [done, supabase, roomId, match.id]);

  const addQuestion = async () => {
    setErr(null);
    const options = opts.map((o) => o.trim()).filter(Boolean);
    if (prompt.trim().length < 3) return setErr("Write the question first.");
    if (options.length < 2) return setErr("Give at least two answers.");
    const answerText = opts[right]?.trim();
    const answer = options.indexOf(answerText ?? "");
    if (answer < 0) return setErr("Mark which answer is right for you.");
    if (!roomId) return setErr("Could not find the room. Reload and try again.");
    setSaving(true);
    let path: string | null = null;
    try {
      if (file) {
        path = `${roomId}/${match.id}/${crypto.randomUUID()}.jpg`;
        const blob = await prepareQuestionPhoto(file);
        const up = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg" });
        if (up.error) throw new Error("The photo did not upload. Try a smaller one.");
      }
      const { error } = await supabase.rpc("kp_add", { p_match: match.id, p_prompt: prompt.trim(), p_options: options, p_answer: answer, p_photo: path });
      if (error) {
        if (path) void supabase.storage.from(BUCKET).remove([path]).then(() => undefined);
        throw new Error(error.message.includes("too_many") ? "That is the most questions you can write." : "That question did not work. Check the answers.");
      }
      setPrompt(""); setOpts(["", "", ""]); setRight(0); setFile(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const removeQuestion = async (id: string) => {
    const { data } = await supabase.rpc("kp_remove", { p_match: match.id, p_id: id });
    if (typeof data === "string") void supabase.storage.from(BUCKET).remove([data]).then(() => undefined);
    setMine((m) => m.filter((q) => q.id !== id));
  };

  const nextRound = async () => {
    if (cur?.photo) await supabase.storage.from(BUCKET).remove([cur.photo]);
    await act("kp_next", {});
  };

  if (s.phase === "write" && !done) {
    const iReady = s.ready[me.id];
    return (
      <div className="flex w-full max-w-xl flex-col gap-3 pb-6" data-noshot>
        <h2 className="text-center font-display text-2xl font-bold">Know Your Person</h2>
        <p className="text-center text-sm text-cream/80">
          Twelve rounds, taking turns. Write up to four questions about yourself for {partner.displayName} to guess, with an optional photo. We fill the rest.
        </p>
        <ul className="space-y-2">
          {mine.map((q) => (
            <li key={q.id} className="flex items-start justify-between gap-2 rounded-xl bg-white/10 p-2 text-sm">
              <span><b>{q.prompt}</b><br /><span className="text-xs text-cream/70">{q.options.map((o, i) => (i === q.answer ? `✓ ${o}` : o)).join(" · ")}{q.photo ? " · photo" : ""}</span></span>
              {!iReady ? <button type="button" aria-label="Remove question" onClick={() => void removeQuestion(q.id)} className="rounded-lg bg-white/15 p-1.5"><Trash2 size={14} /></button> : null}
            </li>
          ))}
        </ul>
        {!iReady && myCount < 4 ? (
          <div className="space-y-2 rounded-2xl bg-white/10 p-3">
            <label className="block text-xs font-bold">Your question, about you
              <input value={prompt} maxLength={140} onChange={(e) => setPrompt(e.target.value)} placeholder="What was my first pet called?" className="mt-1 w-full rounded-lg bg-black/30 px-3 py-2 text-sm font-normal" />
            </label>
            <p className="text-xs font-bold">Answers (tap the circle on the true one)</p>
            {opts.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <input type="radio" name="right" checked={right === i} onChange={() => setRight(i)} aria-label={`Answer ${i + 1} is right`} />
                <input value={o} maxLength={60} onChange={(e) => setOpts((x) => x.map((v, j) => (j === i ? e.target.value : v)))} placeholder={`Answer ${i + 1}`} className="w-full rounded-lg bg-black/30 px-3 py-1.5 text-sm" />
              </div>
            ))}
            {opts.length < 4 ? <button type="button" onClick={() => setOpts((x) => [...x, ""])} className="flex items-center gap-1 text-xs underline"><Plus size={12} /> Another answer</button> : null}
            <div className="flex items-center gap-2 text-xs">
              <label className="flex cursor-pointer items-center gap-1 rounded-lg bg-white/15 px-2 py-1.5 font-bold"><Camera size={14} /> {file ? "Photo added" : "Add a photo"}
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              </label>
              {file ? <button type="button" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ""; }} className="underline">Remove photo</button> : <span className="text-cream/60">Deleted as soon as the round ends.</span>}
            </div>
            {err ? <p role="alert" className="text-xs text-rose-300">{err}</p> : null}
            <button type="button" disabled={saving} onClick={() => void addQuestion()} className="w-full rounded-xl bg-amber-400 px-3 py-2 font-bold text-black disabled:opacity-50">{saving ? "Saving…" : "Add this question"}</button>
          </div>
        ) : null}
        <button type="button" disabled={busy || iReady} onClick={() => void act("kp_ready", {})} className="flex items-center justify-center gap-2 rounded-xl bg-white/25 px-3 py-3 font-bold disabled:opacity-60">
          <Check size={16} /> {iReady ? (s.ready[partner.id] ? "Starting…" : `Waiting for ${partner.displayName}…`) : myCount ? "I'm ready" : "I'm ready (use the deck only)"}
        </button>
        <p className="text-center text-xs text-cream/70">{partner.displayName} has written {s.counts[partner.id] ?? 0} {s.ready[partner.id] ? "and is ready" : ""}</p>
      </div>
    );
  }

  if (done || s.phase === "done") {
    const ok = s.score >= 6;
    return (
      <div className="w-full max-w-xl rounded-2xl bg-white/10 p-5 text-center" data-noshot>
        <h2 className="font-display text-2xl font-bold">{s.score} of {s.total}</h2>
        <p className="mt-1 text-sm text-cream/85">
          {s.score >= 10 ? "You two really do know each other." : ok ? "You know each other well, and now a little better." : "Plenty left to learn about each other. That is the fun part."}
        </p>
      </div>
    );
  }

  if (!cur) return null;
  const subjectName = cur.subject === me.id ? "you" : partner.displayName;
  const iAmSubject = cur.subject === me.id;
  const last = s.last;
  const showImg = photoPath && url?.path === photoPath ? url.href : null;

  return (
    <div className="flex w-full max-w-xl flex-col gap-3 pb-6" data-noshot>
      <div className="flex items-center justify-between text-xs text-cream/70">
        <span>Round {s.round} of {s.total} · about {subjectName}</span>
        <span>{s.score} right so far</span>
      </div>
      <div className="rounded-2xl bg-white/10 p-4">
        {showImg ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={showImg} alt="Photo for this question" className="mb-3 max-h-64 w-full rounded-xl object-contain" />
        ) : null}
        <h2 className="font-display text-xl font-bold">{cur.prompt}</h2>
        <p className="mt-1 text-xs text-cream/70">
          {cur.stage === "subject" ? (iAmSubject ? "Pick your real answer. It stays secret." : `${partner.displayName} is picking their real answer…`)
            : cur.stage === "guess" ? (iAmSubject ? `${partner.displayName} is guessing…` : `What did ${partner.displayName} pick?`)
            : last?.right ? "You got it!" : "Not this time."}
        </p>
        <ul className="mt-3 grid gap-2">
          {cur.options.map((o, i) => {
            const can = !busy && ((cur.stage === "subject" && iAmSubject) || (cur.stage === "guess" && !iAmSubject));
            const reveal = cur.stage === "reveal" && last;
            const isAns = reveal && last.answer === i;
            const isGuess = reveal && last.guess === i;
            return (
              <li key={i}>
                <button
                  type="button"
                  disabled={!can}
                  onClick={() => void act("kp_pick", { p_idx: i })}
                  className={`w-full rounded-xl px-3 py-2 text-left text-sm font-bold ${isAns ? "bg-emerald-400 text-black" : isGuess ? "bg-rose-400 text-black" : "bg-white/20"} disabled:opacity-80`}
                >
                  {o}{isAns ? " ✓ the answer" : ""}{isGuess && !isAns ? " · the guess" : ""}
                </button>
              </li>
            );
          })}
        </ul>
        {cur.stage === "reveal" ? (
          <button type="button" disabled={busy} onClick={() => void nextRound()} className="mt-3 w-full rounded-xl bg-amber-400 px-3 py-2 font-bold text-black disabled:opacity-50">
            {s.round >= s.total ? "See the result" : "Next round"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
