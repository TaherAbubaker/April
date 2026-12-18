"use client";

import { Trophy as TrophyIcon, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CapsulePanel } from "@/components/museum/capsule-panel";
import { PageView } from "@/components/studio/page-view";
import { PixelArt } from "@/components/studio/pixel-art";
import { tint } from "@/components/memories/memory-card";
import { SharedRoom } from "@/components/shared-room/shared-room";
import {
  CABINET_SLOTS,
  earnedTrophies,
  exhibitSignature,
  firstFreeSlot,
  hangable,
  slotOfTrophy,
  toExhibits,
  type ExhibitRow,
} from "@/features/memories/museum";
import { friendlyCapsuleError, mapCapsules, shelfCapsules, type Capsule } from "@/features/memories/capsules";
import { RARITY_LABEL, type Rarity, type Trophy } from "@/features/memories/trophies";
import { memoryTitle, niceDate, stampText, type Memory } from "@/features/memories/types";
import { ROOM_HEIGHT, ROOM_WIDTH, type PlacedItem, type Person, type RoomState } from "@/features/room/types";
import { CABINET_SLOTS as CABINET_POS, FRAME_INNER, SHELF_SLOTS } from "@/features/room/renderer/sprites-museum";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";

const RARITY_COLOR: Record<Rarity, string> = { common: "#c98b57", uncommon: "#6fa8d6", rare: "#c9587a", legendary: "#f2c24f" };

interface Props {
  room: RoomState;
  me: Person;
  partner: Person | null;
  reduceMotion: boolean;
  memories: Memory[];
  trophies: Trophy[];
  initialExhibits: ExhibitRow[];
  initialCapsules: Capsule[];
  names: Record<string, string>;
  /** Today's UTC day, decided on the server. */
  today: string;
}

type Picker = { kind: "frame"; item: PlacedItem } | { kind: "cabinet" } | { kind: "capsules" } | null;

const pct = (v: number, of: number) => `${(v / of) * 100}%`;

export function MuseumRoom({ room, me, partner, reduceMotion, memories, trophies, initialExhibits, initialCapsules, names, today }: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState(initialExhibits);
  const [capsules, setCapsules] = useState(initialCapsules);
  const [picker, setPicker] = useState<Picker>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);

  const exhibits = useMemo(() => toExhibits(rows), [rows]);
  const kept = useMemo(() => hangable(memories), [memories]);
  const byId = useMemo(() => new Map(memories.map((m) => [m.id, m])), [memories]);
  const earned = useMemo(() => earnedTrophies(trophies), [trophies]);
  const trophyByKey = useMemo(() => new Map(trophies.map((t) => [t.key, t])), [trophies]);

  const refetch = useCallback(async () => {
    const { data } = await supabase.from("exhibits").select("slot, kind, memory_id, trophy_key");
    if (!data) return;
    const next: ExhibitRow[] = data.map((r) => ({ slot: r.slot, kind: r.kind, memoryId: r.memory_id, trophyKey: r.trophy_key }));
    setRows((cur) => (exhibitSignature(cur) === exhibitSignature(next) ? cur : next));
    // Something we have never loaded (a memory kept a moment ago): ask the server for a fresh page.
    if (next.some((r) => r.memoryId && !byId.has(r.memoryId))) router.refresh();
  }, [supabase, byId, router]);

  // The other person can change the walls too. Realtime when it is there, a gentle poll as the safety net.
  useEffect(() => {
    const channel = supabase
      .channel(`exhibits:${room.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "exhibits", filter: `room_id=eq.${room.id}` }, () => void refetch())
      .subscribe();
    const poll = setInterval(() => void refetch(), 6000);
    return () => {
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [supabase, room.id, refetch]);

  useEffect(() => {
    if (picker) sheet.current?.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
  }, [picker, reduceMotion]);

  const reloadCapsules = useCallback(async () => {
    const { data } = await supabase.rpc("capsule_list");
    if (data) setCapsules(mapCapsules(data));
  }, [supabase]);

  const capsuleCall = useCallback(
    async (fn: string, args: Record<string, unknown>) => {
      setBusy(true);
      setNote(null);
      const { error } = await supabase.rpc(fn, args);
      if (error) setNote(friendlyCapsuleError(error.message));
      await reloadCapsules();
      setBusy(false);
      if (!error && fn === "capsule_open") router.refresh(); // the memory it leaves behind
      return !error;
    },
    [supabase, reloadCapsules, router],
  );

  const onExhibit = useCallback((item: PlacedItem) => {
    setNote(null);
    setPicker(item.interaction === "cabinet" ? { kind: "cabinet" } : item.interaction === "capsules" ? { kind: "capsules" } : { kind: "frame", item });
    if (item.interaction === "capsules") void reloadCapsules();
  }, [reloadCapsules]);

  const call = useCallback(
    async (fn: "exhibit_set" | "exhibit_clear", args: Record<string, string>) => {
      setBusy(true);
      setNote(null);
      const { error } = await supabase.rpc(fn, args);
      setBusy(false);
      if (error) {
        setNote(/not_earned/.test(error.message) ? "That trophy isn't earned yet." : /no_such_memory/.test(error.message) ? "That memory isn't there any more." : "Couldn't do that just now. Try again?");
        return false;
      }
      await refetch();
      return true;
    },
    [supabase, refetch],
  );

  /** Everything hanging in the room, drawn over the canvas in the same 320x180 space. */
  const overlay = (
    <div className="pointer-events-none absolute inset-0 z-[4]" role="group" aria-label="What hangs in the museum">
      {room.furniture
        .filter((i) => i.key === "museum_frame")
        .map((f) => {
          const ex = exhibits[f.id];
          const m = ex?.memoryId ? byId.get(ex.memoryId) : null;
          if (!m) return null;
          const cover = m.photos[0]?.thumbUrl ?? null;
          return (
            <div
              key={f.id}
              className="absolute overflow-hidden"
              style={{
                left: pct(f.x - f.width / 2 + FRAME_INNER.x, ROOM_WIDTH),
                top: pct(f.y - f.height + FRAME_INNER.y, ROOM_HEIGHT),
                width: pct(FRAME_INNER.w, ROOM_WIDTH),
                height: pct(FRAME_INNER.h, ROOM_HEIGHT),
              }}
              aria-label={`${memoryTitle(m)}, ${niceDate(m.occurredAt)}`}
              role="img"
            >
              {cover ? (
                // eslint-disable-next-line @next/next/no-img-element -- short-lived signed Storage link
                <img src={cover} alt="" className="april-develop h-full w-full object-cover" />
              ) : m.snapshot.art ? (
                <PixelArt art={m.snapshot.art} className="h-full w-full bg-paper object-contain" />
              ) : m.snapshot.page ? (
                <PageView page={m.snapshot.page} className="h-full rounded-none" />
              ) : (
                <div className="flex h-full w-full flex-col justify-between p-[0.6cqw]" style={{ background: tint(m.snapshot.game ?? m.title ?? m.kind) }}>
                  <span className="self-end rotate-6 border border-rose px-[0.5cqw] font-pixel uppercase leading-none text-rose" style={{ fontSize: "1.9cqw" }}>
                    {stampText(m.stamp)}
                  </span>
                  <span className="line-clamp-2 font-pixel leading-none text-ink" style={{ fontSize: "2.6cqw" }}>
                    {memoryTitle(m)}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      {room.furniture
        .filter((i) => i.key === "museum_shelf")
        .flatMap((shelf) =>
          shelfCapsules(capsules).map((c, i) => (
            <span
              key={`${shelf.id}:${c.id}`}
              className={cn("absolute rounded-full", c.state === "ready" && !reduceMotion && "animate-pulse")}
              style={{
                left: pct(shelf.x - shelf.width / 2 + SHELF_SLOTS[i] - 5, ROOM_WIDTH),
                top: pct(shelf.y - 14 - 1, ROOM_HEIGHT),
                width: pct(10, ROOM_WIDTH),
                height: pct(14, ROOM_HEIGHT),
                background:
                  c.state === "ready" ? "linear-gradient(#fbe29a 50%, #f2c24f 50%)" : c.state === "opened" ? "linear-gradient(#cfe5c9 50%, #a9d198 50%)" : "linear-gradient(#f0a3b5 50%, #c9587a 50%)",
                boxShadow: c.state === "ready" ? "0 0 6px 1px #f5c46b" : "inset 0 -1px 0 rgba(0,0,0,.15)",
              }}
              role="img"
              aria-label={`${c.title}: ${c.state === "opened" ? "opened" : c.state === "ready" ? "ready to open" : "sealed"}`}
            />
          )),
        )}
      {room.furniture
        .filter((i) => i.key === "museum_cabinet")
        .flatMap((cab) =>
          CABINET_SLOTS.map((slot, i) => {
            const t = exhibits[slot]?.trophyKey ? trophyByKey.get(exhibits[slot].trophyKey!) : null;
            if (!t) return null;
            const pos = CABINET_POS[i];
            const size = 12;
            return (
              <span
                key={`${cab.id}:${slot}`}
                className="absolute grid place-items-center"
                style={{
                  left: pct(cab.x - cab.width / 2 + pos.x - size / 2, ROOM_WIDTH),
                  top: pct(cab.y - cab.height + pos.y - size / 2 + 1, ROOM_HEIGHT),
                  width: pct(size, ROOM_WIDTH),
                  height: pct(size, ROOM_HEIGHT),
                  color: RARITY_COLOR[t.rarity],
                  filter: t.rarity === "legendary" ? "drop-shadow(0 0 3px #f2c24f)" : undefined,
                }}
                aria-label={`${t.name} (${RARITY_LABEL[t.rarity]})`}
                role="img"
              >
                <TrophyIcon style={{ width: "100%", height: "100%" }} strokeWidth={2.4} fill="currentColor" fillOpacity={0.35} aria-hidden="true" />
              </span>
            );
          }),
        )}
    </div>
  );

  const frameSlot = picker?.kind === "frame" ? picker.item.id : null;
  const frameMemory = frameSlot && exhibits[frameSlot]?.memoryId ? byId.get(exhibits[frameSlot].memoryId!) : null;

  return (
    <div>
      <SharedRoom room={room} me={me} partner={partner} reduceMotion={reduceMotion} area="museum" onExhibit={onExhibit} overlay={overlay} />

      {picker ? (
        <div ref={sheet} role="dialog" aria-label={picker.kind === "frame" ? "Hang a memory" : picker.kind === "capsules" ? "Capsule shelf" : "Trophy cabinet"} className="mt-4 rounded-xl bg-paper p-4 shadow-lift ring-1 ring-linen-deep">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-display text-xl font-semibold">{picker.kind === "frame" ? "Hang a memory" : picker.kind === "capsules" ? "Capsule shelf" : "Trophy cabinet"}</p>
              <p className="text-sm text-ink-soft">
                {picker.kind === "frame"
                  ? "Pick something from your scrapbook. Either of you can change it any time."
                  : picker.kind === "capsules"
                    ? "Write to the two of you, seal it, and open it together on the day."
                    : `Up to ${CABINET_SLOTS.length} favourites. Tap a trophy to put it in, tap again to take it out.`}
              </p>
            </div>
            <button type="button" onClick={() => setPicker(null)} aria-label="Close" className="rounded p-1 text-ink-soft hover:bg-petal">
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          {note && picker.kind !== "capsules" ? (
            <p role="status" className="mt-3 rounded-md bg-petal px-3 py-2 text-sm font-bold text-rose-deep">
              {note}
            </p>
          ) : null}

          {picker.kind === "capsules" ? (
            <CapsulePanel
              capsules={capsules}
              names={names}
              meId={me.id}
              today={today}
              busy={busy}
              note={note}
              onCreate={(title, date) => capsuleCall("capsule_create", { p_title: title, p_unlock_on: date })}
              onAdd={(id, body) => capsuleCall("capsule_add", { p_capsule: id, p_body: body })}
              onOpen={(id) => capsuleCall("capsule_open", { p_capsule: id })}
            />
          ) : picker.kind === "frame" ? (
            <>
              {frameMemory ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-linen/60 p-3 text-sm">
                  <span className="font-bold">Now hanging: {memoryTitle(frameMemory)}</span>
                  <Link href={`/memories/${frameMemory.id}`} className="font-bold text-rose-deep underline">
                    Open it
                  </Link>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void call("exhibit_clear", { p_slot: picker.item.id })}
                    className="ml-auto rounded-full border border-linen-deep bg-paper px-3 py-1 font-bold text-ink-soft hover:bg-petal disabled:opacity-50"
                  >
                    Take it down
                  </button>
                </div>
              ) : null}
              {kept.length === 0 ? (
                <p className="mt-4 text-sm text-ink-soft">
                  Nothing in your scrapbook yet. Keep a game from <Link href="/memories" className="font-bold text-rose-deep underline">Memories</Link>, then come back to hang it.
                </p>
              ) : (
                <ul className="mt-3 grid max-h-80 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
                  {kept.map((m) => {
                    const cover = m.photos[0]?.thumbUrl ?? null;
                    const here = frameMemory?.id === m.id;
                    const elsewhere = rows.find((r) => r.memoryId === m.id && r.slot !== picker.item.id);
                    return (
                      <li key={m.id}>
                        <button
                          type="button"
                          disabled={busy || here}
                          onClick={async () => {
                            if (await call("exhibit_set", { p_slot: picker.item.id, p_kind: "memory", p_id: m.id })) setPicker(null);
                          }}
                          className={cn("flex w-full items-center gap-3 rounded-lg border border-linen-deep bg-paper p-2 text-left transition-colors hover:border-blossom hover:bg-petal disabled:opacity-60", here && "border-rose")}
                        >
                          {cover ? (
                            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed Storage link
                            <img src={cover} alt="" className="h-12 w-16 shrink-0 rounded object-cover" />
                          ) : (
                            <span className="grid h-12 w-16 shrink-0 place-items-center rounded font-pixel text-xs uppercase text-rose" style={{ background: tint(m.snapshot.game ?? m.title ?? m.kind) }}>
                              {stampText(m.stamp)}
                            </span>
                          )}
                          <span className="min-w-0">
                            <span className="block truncate font-bold">{memoryTitle(m)}</span>
                            <span className="block text-xs text-ink-faint">
                              {niceDate(m.occurredAt)}
                              {elsewhere ? " · hanging elsewhere (moves here)" : ""}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          ) : earned.length === 0 ? (
            <p className="mt-4 text-sm text-ink-soft">No trophies yet. Play a few games together and they will show up here.</p>
          ) : (
            <ul className="mt-3 grid max-h-80 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {earned.map((t) => {
                const inSlot = slotOfTrophy(exhibits, t.key);
                const free = firstFreeSlot(exhibits);
                return (
                  <li key={t.key}>
                    <button
                      type="button"
                      disabled={busy || (!inSlot && !free)}
                      onClick={() => {
                        if (inSlot) void call("exhibit_clear", { p_slot: inSlot });
                        else if (free) void call("exhibit_set", { p_slot: free, p_kind: "trophy", p_id: t.key });
                      }}
                      aria-pressed={!!inSlot}
                      className={cn("flex w-full items-center gap-3 rounded-lg border border-linen-deep bg-paper p-2 text-left transition-colors hover:border-blossom hover:bg-petal disabled:opacity-50", inSlot && "border-rose bg-petal/60")}
                    >
                      <span style={{ color: RARITY_COLOR[t.rarity] }} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-linen/60">
                        <TrophyIcon size={22} fill="currentColor" fillOpacity={0.35} aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-bold">{t.name}</span>
                        <span className="block text-xs text-ink-faint">
                          {RARITY_LABEL[t.rarity]}
                          {inSlot ? " · in the cabinet" : !free ? " · cabinet is full" : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
