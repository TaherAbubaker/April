"use client";

import { motion } from "framer-motion";
import { Archive, Backpack, BedDouble, BookOpen, Cat, Clock, Coffee, Flower2, Footprints, Frame, Lamp, Layers, Mail, Music, Package, PanelTop, Refrigerator, Shirt, Sofa, Tv, Umbrella, type LucideIcon } from "lucide-react";
import { useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { Heat, UcState } from "@/features/arcade/classics";

export const SPOTS: { name: string; Icon: LucideIcon }[] = [
  { name: "Cushion", Icon: Sofa },
  { name: "Bookshelf", Icon: BookOpen },
  { name: "Plant pot", Icon: Flower2 },
  { name: "Lamp", Icon: Lamp },
  { name: "Mug", Icon: Coffee },
  { name: "Pillow", Icon: BedDouble },
  { name: "Drawer", Icon: Archive },
  { name: "Frame", Icon: Frame },
  { name: "Basket", Icon: Package },
  { name: "Coat", Icon: Shirt },
  { name: "TV stand", Icon: Tv },
  { name: "Rug", Icon: Layers },
  { name: "Lucky's bed", Icon: Cat },
  { name: "Shoes", Icon: Footprints },
  { name: "Umbrella stand", Icon: Umbrella },
  { name: "Fridge", Icon: Refrigerator },
  { name: "Clock", Icon: Clock },
  { name: "Backpack", Icon: Backpack },
  { name: "Jukebox", Icon: Music },
  { name: "Window sill", Icon: PanelTop },
];
export const SPOT_COLS = 5;
const HEAT: Record<Heat, { label: string; bg: string }> = {
  found: { label: "Found!", bg: "#6fcf97" },
  hot: { label: "Hot", bg: "#e2574c" },
  warm: { label: "Warm", bg: "#e2863d" },
  cool: { label: "Cool", bg: "#56a8d8" },
  cold: { label: "Cold", bg: "#3a5a9a" },
};

export function CushionBody({ match, me, partner, busy, act, reduceMotion }: BodyProps<UcState>) {
  const s = match.state;
  const over = match.status !== "active";
  const iHide = s.hider === me.id;
  const hiderName = iHide ? "You" : partner.displayName;
  const [pick, setPick] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [hint, setHint] = useState("");
  const reveal = s.phase === "found" || s.phase === "missed";
  const guessAt = (i: number) => s.guesses.find((g) => g.spot === i);
  const canSeek = s.phase === "seek" && !iHide && !over;
  const canHide = s.phase === "hide" && iHide && !over;

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-3">
      <div className="flex items-center gap-3 text-sm text-cream/80">
        <span className="font-bold">Round {Math.min(s.round, s.rounds)} of {s.rounds}</span>
        <span>· found {s.found}</span>
        {s.phase === "seek" ? <span>· {s.tries - s.guesses.length} {s.tries - s.guesses.length === 1 ? "try" : "tries"} left</span> : null}
      </div>

      <p className="text-center text-sm text-cream/85" aria-live="polite">
        {canHide ? "Pick a hiding place for your note, and write what it says." : s.phase === "hide" ? `${hiderName} ${iHide ? "are" : "is"} hiding a note. No peeking…` : s.phase === "seek" ? (iHide ? `${partner.displayName} is searching. Hot means close.` : `${hiderName} hid a note somewhere in the room. Find it!`) : s.phase === "found" ? "Found it!" : "Not this time. Here is where it was."}
      </p>

      <div className="grid w-full grid-cols-5 gap-1.5 sm:gap-2" role="group" aria-label="Hiding places">
        {SPOTS.map(({ name, Icon }, i) => {
          const g = guessAt(i);
          const isSpot = reveal && s.spot === i;
          const chosen = canHide && pick === i;
          return (
            <button
              key={name}
              type="button"
              disabled={busy || (!canSeek && !canHide) || Boolean(g)}
              onClick={() => (canHide ? setPick(i) : void act("uc_seek", { p_spot: i }))}
              aria-label={`${name}${g ? `, ${HEAT[g.heat].label}` : ""}`}
              className={`relative grid aspect-square min-w-0 place-content-center place-items-center gap-0.5 overflow-hidden rounded-xl p-0.5 text-[9px] font-bold leading-none ring-1 transition active:scale-95 sm:text-[11px] ${chosen ? "bg-[#f2c94c] text-[#2b2233] ring-white" : "bg-[#3a2c55] ring-white/10 hover:bg-[#4a3870] disabled:hover:bg-[#3a2c55]"} ${isSpot ? "bg-[#6fcf97] text-[#14221f]" : ""}`}
              style={g ? { background: HEAT[g.heat].bg } : undefined}
            >
              <Icon className="size-5 sm:size-6" aria-hidden="true" />
              <span className="max-w-full break-words text-center leading-tight">{name}</span>
              {g ? <span className="text-[8px] font-extrabold uppercase sm:text-[10px]">{HEAT[g.heat].label}</span> : null}
              {isSpot ? <Mail size={16} className="absolute right-1 top-1" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>

      {s.phase === "seek" && s.hint ? (
        <p className="w-full rounded-xl bg-[#fff7e8] px-3 py-2 text-center text-sm font-semibold text-[#2b2233]">
          <span className="text-xs font-bold uppercase tracking-wider opacity-60">Hint · </span>{s.hint}
        </p>
      ) : null}

      {canHide ? (
        <div className="flex w-full flex-col gap-2">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 140))}
            rows={3}
            placeholder="Write something sweet, silly or secret…"
            aria-label="Your note"
            className="w-full resize-none rounded-xl bg-[#fff7e8] p-3 text-[#2b2233] placeholder:text-[#2b2233]/50"
          />
          <input
            value={hint}
            onChange={(e) => setHint(e.target.value.slice(0, 80))}
            placeholder="A hint for them, if you want (optional)"
            aria-label="Optional hint"
            className="w-full rounded-xl bg-[#fff7e8] px-3 py-2 text-sm text-[#2b2233] placeholder:text-[#2b2233]/50"
          />
          <button
            type="button"
            disabled={busy || pick === null || !note.trim()}
            onClick={() => void act("uc_hide", { p_spot: pick, p_note: note.trim(), p_hint: hint.trim() || null }).then(() => { setNote(""); setHint(""); setPick(null); })}
            className="self-center rounded-full bg-rose px-6 py-2.5 text-sm font-bold text-white hover:bg-rose-deep disabled:opacity-50"
          >
            Hide it{pick !== null ? ` under the ${SPOTS[pick].name.toLowerCase()}` : ""}
          </button>
        </div>
      ) : null}

      {reveal && s.note ? (
        <motion.div initial={reduceMotion ? false : { rotate: -4, y: 20, opacity: 0 }} animate={{ rotate: -1, y: 0, opacity: 1 }} className="w-full rounded-lg bg-[#fff7e8] p-4 text-[#2b2233] shadow-xl">
          <p className="text-xs font-bold uppercase text-rose-deep">From {s.hider === me.id ? "you" : partner.displayName} · under the {s.spot !== undefined ? SPOTS[s.spot].name.toLowerCase() : "…"}</p>
          <p className="mt-1 whitespace-pre-wrap text-lg font-semibold">{s.note}</p>
        </motion.div>
      ) : null}
      {reveal && !over ? (
        <button type="button" disabled={busy} onClick={() => void act("uc_next", {})} className="rounded-full bg-rose px-6 py-2.5 text-sm font-bold text-white hover:bg-rose-deep disabled:opacity-60">
          {s.round >= s.rounds ? "See how we did" : "Next round"}
        </button>
      ) : null}
    </div>
  );
}
