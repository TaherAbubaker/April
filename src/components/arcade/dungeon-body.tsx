"use client";

import { Dices, Heart, Package, Swords } from "lucide-react";
import { useEffect, useState } from "react";
import { DungeonArt } from "@/components/arcade/dungeon-art";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { DgState } from "@/features/arcade/classics";
import { endingCount, storyByKey } from "@/features/arcade/dungeon";
import { bonusFor, CLASSES, condOk, lockedReason } from "@/features/arcade/dungeon/engine";
import { sfx } from "@/features/arcade/sfx";

/** Dungeon Tales. A written co-op campaign. The story text is bundled; dice, hearts, items and endings are the server's. */

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const nice = (t: string) => t.replace(/_/g, " ");

export function DungeonBody(props: BodyProps<DgState>) {
  const { match, me, partner, busy, act, supabase } = props;
  const s = match.state;
  const story = storyByKey(s.story);
  const [pickedAt, setPickedAt] = useState<{ scene: string | null; id: string } | null>(null);
  const picked = pickedAt && pickedAt.scene === s.scene ? pickedAt.id : null;
  const [found, setFound] = useState<number | null>(null);
  const names: Record<string, string> = { [me.id]: me.displayName, [partner.id]: partner.displayName };

  useEffect(() => {
    if (s.phase !== "done" || !story) return;
    let live = true;
    void supabase
      .from("dg_endings")
      .select("ending", { count: "exact", head: true })
      .eq("story", story.key)
      .then(({ count }) => { if (live) setFound(count ?? null); });
    return () => { live = false; };
  }, [s.phase, story, supabase]);
  useEffect(() => {
    if (s.last?.kind === "check") (s.last.ok ? sfx.sparkle : sfx.miss)();
  }, [s.last]);

  if (!story) return <p className="rounded-2xl bg-white/10 p-4 text-sm">This story is not in this version of the app. Update April and rejoin.</p>;

  if (s.phase === "party") {
    const mine = s.cls[me.id];
    const theirs = s.cls[partner.id];
    return (
      <div className="flex w-full max-w-2xl flex-col gap-4 pb-6" data-noshot>
        <div className="overflow-hidden rounded-3xl ring-1 ring-white/15">
          <DungeonArt art={story.art} className="block w-full" />
        </div>
        <div className="text-center">
          <h2 className="font-display text-2xl font-bold">{story.title}</h2>
          <p className="mx-auto mt-1 max-w-prose text-sm text-cream/80">{story.blurb}</p>
          <p className="mt-1 text-xs text-cream/60">About {story.minutes} minutes · {endingCount(story)} endings</p>
        </div>
        <p className="text-center text-sm font-bold">Choose who you are. Each of you takes a different one.</p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {CLASSES.map((c) => {
            const taken = theirs === c.key;
            const isMine = mine === c.key;
            return (
              <li key={c.key}>
                <button
                  type="button"
                  disabled={busy || taken}
                  aria-pressed={isMine}
                  onClick={() => void act("dg_class", { p_class: c.key })}
                  className={`w-full rounded-2xl p-3 text-left ring-1 transition ${isMine ? "bg-rose/80 ring-rose" : "bg-white/10 ring-white/15 hover:bg-white/15"} disabled:opacity-50`}
                >
                  <span className="font-display text-lg font-bold">{c.name}</span>
                  <span className="ml-2 text-xs text-cream/70">{cap(c.main)} +3 · {cap(c.side)} +1</span>
                  <span className="mt-0.5 block text-sm text-cream/85">{c.blurb}</span>
                  {taken ? <span className="mt-1 block text-xs font-bold">{partner.displayName} is the {c.name}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="text-center text-xs text-cream/70">{mine && !theirs ? `Waiting for ${partner.displayName} to choose…` : mine ? "Starting…" : ""}</p>
      </div>
    );
  }

  const sc = s.scene ? story.scenes[s.scene] : undefined;
  if (!sc) return null;
  const view = { cls: s.cls, items: s.items, flags: s.flags };

  if (s.phase === "done") {
    const kind = sc.end?.kind ?? "bad";
    return (
      <div className="flex w-full max-w-2xl flex-col gap-3 pb-6">
        <div className="overflow-hidden rounded-3xl ring-1 ring-white/15">
          <DungeonArt art={sc.art ?? story.art} className="block w-full" />
        </div>
        <LastBanner s={s} names={names} />
        <div className="rounded-3xl bg-white/10 p-5 ring-1 ring-white/15">
          <p className="text-xs font-bold uppercase tracking-wide text-gold">{kind === "good" ? "A good ending" : kind === "bittersweet" ? "A bittersweet ending" : "A bad ending"}</p>
          <h2 className="font-display text-2xl font-bold">{sc.end?.title}</h2>
          {sc.text?.map((p, i) => <p key={i} className="mt-2 text-sm leading-relaxed text-cream/90">{p}</p>)}
        </div>
        <p className="text-center text-sm text-cream/80">
          {found != null ? `You have found ${found} of ${endingCount(story)} endings in ${story.title}. ` : ""}
          {kind === "bad" ? "Play it again and choose differently." : "There are other endings to find."}
        </p>
      </div>
    );
  }

  const avail = (sc.choices ?? []).filter((c) => condOk(c.need, view));
  const single = avail.length === 1 && !avail[0].check;
  const lead = sc.mode === "lead" && !single;
  const myCall = !lead || s.lead === me.id;
  const iVoted = Boolean(s.voted?.[me.id]);
  const theyVoted = Boolean(s.voted?.[partner.id]);
  const pick = (id: string) => {
    setPickedAt({ scene: s.scene, id });
    sfx.tick();
    void act("dg_choose", { p_choice: id });
  };

  return (
    <div className="flex w-full max-w-2xl flex-col gap-3 pb-6">
      <div className="overflow-hidden rounded-3xl ring-1 ring-white/15" data-noshot>
        <DungeonArt art={sc.art ?? story.art} className="block w-full" />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm" data-noshot>
        <span className="flex items-center gap-0.5" aria-label={`${s.hp} of ${s.max} hearts`}>
          {Array.from({ length: s.max }, (_, i) => <Heart key={i} size={18} className={i < s.hp ? "fill-rose text-rose" : "text-white/30"} aria-hidden="true" />)}
        </span>
        {s.items.map((it) => (
          <span key={it} className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-xs font-bold"><Package size={12} aria-hidden="true" />{nice(it)}</span>
        ))}
        <span className="ml-auto text-xs text-cream/70">{names[me.id]}: {cap(s.cls[me.id] ?? "")} · {names[partner.id]}: {cap(s.cls[partner.id] ?? "")}</span>
      </div>
      <LastBanner s={s} names={names} />
      <div className="rounded-3xl bg-white/10 p-5 ring-1 ring-white/15">
        <h2 className="font-display text-xl font-bold">{sc.title}</h2>
        {sc.text?.map((p, i) => <p key={i} className="mt-2 text-sm leading-relaxed text-cream/90">{p}</p>)}
      </div>
      <div data-noshot>
        <p className="mb-1.5 text-center text-xs text-cream/75">
          {single
            ? "Either of you can move the story on."
            : lead
              ? myCall ? "It is your call this time." : `${names[partner.id]} makes this call.`
              : iVoted ? (theyVoted ? "Deciding…" : `Waiting for ${names[partner.id]}. You can still change your mind.`) : "Choose in secret. If you differ, the dice decide."}
        </p>
        <ul className="grid gap-2">
          {(sc.choices ?? []).map((c) => {
            const open = condOk(c.need, view);
            const bonus = c.check ? bonusFor(s.cls, c.check.stat) + (c.check.aid && s.items.includes(c.check.aid) ? 2 : 0) : 0;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  disabled={busy || !open || !myCall}
                  aria-pressed={picked === c.id && !single}
                  onClick={() => pick(c.id)}
                  className={`w-full rounded-2xl px-4 py-3 text-left text-sm ring-1 transition disabled:opacity-45 ${picked === c.id && !single ? "bg-rose/80 ring-rose" : "bg-white/10 ring-white/15 hover:bg-white/15"}`}
                >
                  <span className="font-bold">{c.text}</span>
                  {c.check ? (
                    <span className="mt-0.5 flex items-center gap-1 text-xs text-cream/75"><Dices size={13} aria-hidden="true" /> {cap(c.check.stat)} check, need {c.check.dc}{bonus ? ` · your bonus +${bonus}` : ""}</span>
                  ) : null}
                  {!open && c.need ? <span className="mt-0.5 block text-xs text-cream/70">{lockedReason(c.need)}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function LastBanner({ s, names }: { s: DgState; names: Record<string, string> }) {
  const l = s.last;
  if (!l) return null;
  return (
    <div className="space-y-1 text-sm" data-noshot>
      {l.tie ? (
        <p className="rounded-2xl bg-white/10 px-3 py-2 ring-1 ring-white/15">
          <Dices size={14} className="mr-1 inline" aria-hidden="true" />
          You chose differently. {names[l.tie.a] ?? "One"} rolled {l.tie.ra} for &ldquo;{l.tie.ta}&rdquo;, {names[l.tie.b] ?? "two"} rolled {l.tie.rb} for &ldquo;{l.tie.tb}&rdquo;. {l.tie.ra > l.tie.rb ? names[l.tie.a] : names[l.tie.b]} wins the roll.
        </p>
      ) : l.agreed ? (
        <p className="rounded-2xl bg-white/10 px-3 py-2 ring-1 ring-white/15">You both chose the same.</p>
      ) : null}
      {l.kind === "check" ? (
        <p className={`rounded-2xl px-3 py-2 ring-1 ${l.ok ? "bg-leaf/25 ring-leaf/40" : "bg-rose/25 ring-rose/40"}`}>
          <Swords size={14} className="mr-1 inline" aria-hidden="true" />
          {cap(l.stat ?? "")} check: rolled {l.roll}{l.bonus ? ` + ${l.bonus}` : ""} = {l.total} against {l.dc}. {l.roll === 20 ? "A perfect roll! " : l.roll === 1 ? "A fumble. " : ""}{l.ok ? "Success." : "Not this time."}
        </p>
      ) : null}
    </div>
  );
}
