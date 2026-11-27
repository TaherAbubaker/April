"use client";

import { Gamepad2, Leaf, MessageCircle, Trophy } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { asGameKey, GAME_NAMES } from "@/components/arcade/arcade-provider";
import { Card, CardTitle } from "@/components/ui/card";
import { timeAgo } from "@/features/arcade/format";
import { createClient } from "@/lib/supabase/client";

interface Props {
  roomId: string;
  meId: string;
  names: Record<string, string>;
}

interface Item {
  key: string;
  at: string;
  kind: "game" | "fern" | "chat";
  text: string;
}

const ICON = { game: Trophy, fern: Leaf, chat: MessageCircle } as const;

/** "Recently" on Home: games, the fern and chat, newest first. It keeps itself fresh. */
export function RecentCard({ roomId, meId, names }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState<Item[] | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [night, setNight] = useState<{ cap: number; totals: Record<string, number> } | null>(null);

  const load = useCallback(async () => {
    const [games, room, msgs] = await Promise.all([
      supabase.from("game_matches").select("id, game, winner, finished_at, status, state").eq("room_id", roomId).eq("status", "finished").order("finished_at", { ascending: false }).limit(4),
      supabase.from("shared_rooms").select("fern_watered_at").eq("id", roomId).maybeSingle(),
      supabase.from("messages").select("id, sender_id, created_at").eq("room_id", roomId).order("created_at", { ascending: false }).limit(1),
    ]);
    const lamp = await supabase.rpc("lamp_overview");
    const mini = await supabase.rpc("mini_overview");
    const status = await supabase.rpc("game_night_status");
    if (status.data && typeof status.data === "object" && "totals" in status.data) setNight(status.data as { cap: number; totals: Record<string, number> });
    const next: Item[] = [];
    for (const g of games.data ?? []) {
      if (!g.finished_at) continue;
      const xpMap = (g.state as { xp?: Record<string, { got: number; night: number; cap: number }> } | null)?.xp;
      const x = g.winner ? xpMap?.[g.winner] : undefined;
      const who = g.winner === meId ? "You" : (names[g.winner ?? ""] ?? "Someone");
      next.push({ key: `g-${g.id}`, at: g.finished_at, kind: "game", text: `${g.winner ? `${who} won at ${GAME_NAMES[asGameKey(g.game)]}` : `${GAME_NAMES[asGameKey(g.game)]} ended in a draw`}${x && x.got > 0 ? ` · +${x.got} XP (${x.night}/${x.cap})` : ""}` });
    }
    const last = (lamp.data as { last?: { closedAt: string; cards: number; xp: Record<string, { got: number }> } | null } | null)?.last;
    if (last) {
      const got = last.xp?.[meId]?.got;
      next.push({ key: "lamp", at: last.closedAt, kind: "game", text: `Lamplight: ${last.cards} ${last.cards === 1 ? "card" : "cards"} together${got ? ` · +${got} XP` : ""}` });
    }
    const mo = mini.data as import("@/features/minigames/types").MiniOverview | null;
    if (mo?.mim.last) {
      const got = mo.mim.last.xp?.[meId]?.got;
      next.push({ key: "mim", at: mo.mim.last.at, kind: "game", text: mo.mim.last.status === "matched" ? `Met in the middle at “${mo.mim.last.word}”${got ? ` · +${got} XP` : ""}` : "Meet in the Middle: no match" });
    }
    if (mo?.ror.last) {
      const got = mo.ror.last.xp?.[meId]?.got;
      next.push({ key: "ror", at: mo.ror.last.at, kind: "game", text: `Real or Rumor: ${mo.ror.last.rounds} stories${got ? ` · +${got} XP` : ""}` });
    }
    if (room.data?.fern_watered_at) next.push({ key: "fern", at: room.data.fern_watered_at, kind: "fern", text: "The fern got a drink" });
    const m = msgs.data?.[0];
    if (m) next.push({ key: `m-${m.id}`, at: m.created_at, kind: "chat", text: m.sender_id === meId ? "You sent a message" : `${names[m.sender_id] ?? "Someone"} sent a message` });
    next.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    setItems(next.slice(0, 6));
    setNow(Date.now());
  }, [supabase, roomId, meId, names]);

  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const poll = setInterval(() => void load(), 10000);
    const wake = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearTimeout(first);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [load]);

  return (
    <Card>
      <CardTitle>Recently</CardTitle>
      {night ? (
        <p className="mt-1 text-xs font-bold text-ink-soft">
          Game XP tonight:{" "}
          {Object.entries(night.totals)
            .sort(([a]) => (a === meId ? -1 : 1))
            .map(([id, n]) => `${id === meId ? "You" : (names[id] ?? "Partner")} ${n}/${night.cap}`)
            .join(" · ")}
        </p>
      ) : null}
      {items === null ? (
        <p className="mt-2 text-sm text-ink-soft">One moment…</p>
      ) : items.length === 0 ? (
        <p className="mt-2 text-sm text-ink-soft">Nothing yet. Your first game, message or watering will show up here.</p>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {items.map((i) => {
            const Icon = ICON[i.kind] ?? Gamepad2;
            return (
              <li key={i.key} className="flex items-center gap-2.5 rounded-md bg-cream px-3 py-1.5 text-sm shadow-inset">
                <Icon size={15} className="shrink-0 text-rose" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate font-bold">{i.text}</span>
                <span className="shrink-0 text-xs text-ink-soft">{timeAgo(i.at, now)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
