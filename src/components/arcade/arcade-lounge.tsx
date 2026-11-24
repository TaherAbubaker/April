"use client";

import { Crown, Play } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { gamePath, useArcade } from "@/components/arcade/arcade-provider";
import { ArcadeScene } from "@/components/arcade/arcade-scene";
import { useMusic } from "@/components/music/music-provider";
import { useRequests } from "@/components/requests/requests-provider";
import { Card, CardTitle } from "@/components/ui/card";
import { timeAgo } from "@/features/arcade/format";
import type { ArcadeView } from "@/features/arcade/scene";
import { type Scoreboard } from "@/features/arcade/uno";
import { levelForXp } from "@/features/progression/room-level";
import { fernStage } from "@/features/room/growth";
import { ambienceAt } from "@/features/room/ambience";
import type { Person } from "@/features/room/types";
import { createClient } from "@/lib/supabase/client";

const WHERE_LABEL = { home: "Home", play: "the Arcade", chat: "Chat", elsewhere: "April" } as const;

interface Props {
  me: Person;
  partner: Person | null;
  roomId: string;
  xp: number;
  catAccessory: string | null;
  initialScoreboard: Scoreboard;
  reduceMotion: boolean;
}

function useScoreboard(initial: Scoreboard, watch: string | null) {
  const [board, setBoard] = useState(initial);
  const supabase = useMemo(() => createClient(), []);
  const refresh = useCallback(async () => {
    const { data } = await supabase.rpc("game_scoreboard");
    if (data) setBoard(data as Scoreboard);
  }, [supabase]);
  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0); // a game may have just ended
    const poll = setInterval(() => void refresh(), 8000);
    return () => {
      clearTimeout(first);
      clearInterval(poll);
    };
  }, [refresh, watch]);
  return board;
}

export function ArcadeLounge({ me, partner, roomId, xp, catAccessory, initialScoreboard, reduceMotion }: Props) {
  void roomId;
  const { partnerOnline, partnerWhere, activeMatchId } = useArcade();
  const { outgoing, send, cancel } = useRequests();
  const music = useMusic();
  const board = useScoreboard(initialScoreboard, activeMatchId);
  const [message, setMessage] = useState<string | null>(null);

  const partnerName = partner?.displayName ?? "Your person";
  const myWins = board.wins[me.id] ?? 0;
  const theirWins = partner ? (board.wins[partner.id] ?? 0) : 0;
  const invite = outgoing.find((r) => r.kind === "game_invite");
  const seated = partnerWhere === "play";
  const names: Record<string, string> = { [me.id]: me.displayName, ...(partner ? { [partner.id]: partner.displayName } : {}) };

  const deal = useCallback(async () => {
    setMessage(null);
    const error = await send("game_invite", { game: "uno" });
    if (error) setMessage(error);
  }, [send]);

  const view = useMemo<ArcadeView>(
    () => ({
      me: me.avatar,
      partner: partner?.avatar ?? null,
      partnerSeated: seated,
      catAccessory,
      fernStage: fernStage(levelForXp(xp)),
      jukeboxPlaying: music.playing,
      matchActive: activeMatchId !== null,
      weather: ambienceAt(new Date()).weather,
      reducedMotion: reduceMotion,
    }),
    [me.avatar, partner?.avatar, seated, catAccessory, xp, music.playing, activeMatchId, reduceMotion],
  );

  const total = myWins + theirWins;
  const leader = myWins === theirWins ? null : myWins > theirWins ? me.displayName : partnerName;
  const streak = board.streak && board.streak.n >= 2 ? `${names[board.streak.who] ?? "Someone"}: ${board.streak.n} in a row` : "";
  const boardText = {
    heading: "RIVALRY",
    line: partner ? `${me.displayName.slice(0, 7)} ${myWins}-${theirWins} ${partnerName.slice(0, 7)}` : "No rival yet",
    note: total === 0 ? "First game's free" : (streak || (leader ? `${leader} leads` : "All square")),
  };

  // What the strip under the scene says, and the one thing you can do about it.
  let status: string;
  let action: { label: string; onClick?: () => void; href?: string; busy?: boolean } | null = null;
  if (!partner) {
    status = "Your person hasn't joined yet. The arcade is more fun with two.";
  } else if (activeMatchId) {
    status = `A game of UNO is on the table.`;
    action = { label: "Rejoin", href: gamePath(activeMatchId) };
  } else if (invite) {
    status = `Invite sent. Waiting for ${partnerName} to sit down…`;
    action = { label: "Cancel", onClick: () => void cancel(invite.id) };
  } else {
    status = seated
      ? `${partnerName} is at the table.`
      : partnerOnline
        ? `${partnerName} is in ${WHERE_LABEL[partnerWhere ?? "elsewhere"]}. Call them over?`
        : `${partnerName} isn't around right now. Leave an invite and it will be waiting.`;
    action = { label: "Deal them in", onClick: () => void deal() };
  }

  const dot = !partner ? "bg-ink-faint" : seated ? "bg-leaf" : partnerOnline ? "bg-sun" : "bg-ink-faint";

  return (
    <div className="space-y-6">
      <section aria-label="The Arcade" className="overflow-hidden rounded-xl bg-[#241b36] shadow-lift ring-1 ring-dusk">
        <ArcadeScene
          view={view}
          board={boardText}
          onChair={partner && !activeMatchId && !invite ? () => void deal() : undefined}
          chairLabel={`Invite ${partnerName} to play UNO`}
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-dusk px-4 py-3 text-cream">
          <span className={`size-2.5 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
          <p className="min-w-0 flex-1 text-sm font-bold" aria-live="polite">
            {status}
          </p>
          {action ? (
            action.href ? (
              <Link href={action.href} className="rounded-full bg-rose px-4 py-1.5 text-sm font-bold text-white hover:bg-rose-deep">
                {action.label}
              </Link>
            ) : (
              <button type="button" onClick={action.onClick} className="rounded-full bg-rose px-4 py-1.5 text-sm font-bold text-white hover:bg-rose-deep">
                {action.label}
              </button>
            )
          ) : null}
        </div>
        {message ? (
          <p role="alert" className="bg-dusk px-4 pb-3 text-sm font-bold text-blossom">
            {message}
          </p>
        ) : null}
      </section>

      <section aria-labelledby="games-heading">
        <h2 id="games-heading" className="font-display text-2xl font-semibold">
          Games
        </h2>
        <ul className="mt-3 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <li>
            <UnoCard
              record={partner ? `${me.displayName} ${myWins} · ${theirWins} ${partnerName}` : null}
              activeHref={activeMatchId ? gamePath(activeMatchId) : null}
              invited={Boolean(invite)}
              canPlay={Boolean(partner)}
              onPlay={() => void deal()}
            />
          </li>
        </ul>
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardTitle>The score</CardTitle>
          {partner ? (
            <div className="mt-3 flex items-center justify-around text-center">
              <Score name={me.displayName} wins={myWins} lead={myWins > theirWins} />
              <span className="font-pixel text-2xl text-ink-faint" aria-hidden="true">
                vs
              </span>
              <Score name={partnerName} wins={theirWins} lead={theirWins > myWins} />
            </div>
          ) : (
            <p className="mt-2 text-sm text-ink-soft">The score starts when your person joins.</p>
          )}
          {streak ? <p className="mt-3 text-center text-sm font-bold text-rose-deep">{streak}</p> : null}
        </Card>

        <Card>
          <CardTitle>Recent games</CardTitle>
          {board.recent.length === 0 ? (
            <p className="mt-2 text-sm text-ink-soft">Nothing yet. Every finished game is a point on the board.</p>
          ) : (
            <ul className="mt-3 space-y-1.5">
              {board.recent.slice(0, 6).map((g) => (
                <li key={g.id} className="flex items-center justify-between rounded-md bg-cream px-3 py-1.5 text-sm shadow-inset">
                  <span className="font-bold">{names[g.winner] ?? "Someone"} won</span>
                  <span className="text-ink-soft">UNO · {timeAgo(g.finishedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Score({ name, wins, lead }: { name: string; wins: number; lead: boolean }) {
  return (
    <div>
      <p className="flex items-center justify-center gap-1 text-sm font-bold text-ink-soft">
        {lead ? <Crown size={14} className="text-gold" aria-label="Leading" /> : null}
        {name}
      </p>
      <p className="font-pixel text-5xl text-rose-deep">{wins}</p>
    </div>
  );
}

/** A little cabinet poster for UNO: a fan of cards on a plum panel. */
function UnoCard({
  record,
  activeHref,
  invited,
  canPlay,
  onPlay,
}: {
  record: string | null;
  activeHref: string | null;
  invited: boolean;
  canPlay: boolean;
  onPlay(): void;
}) {
  return (
    <article className="flex h-full gap-4 rounded-xl border border-linen bg-paper/80 p-3.5 shadow-soft">
      <div className="grid w-28 shrink-0 place-items-center overflow-hidden rounded-lg bg-[#2b2142] sm:w-32" aria-hidden="true">
        <svg viewBox="0 0 48 40" className="h-full w-full" shapeRendering="crispEdges">
          <rect width="48" height="40" fill="#2b2142" />
          <rect x="0" y="34" width="48" height="6" fill="#3a2646" />
          {[
            { x: 8, r: -18, c: "#d8584a" },
            { x: 16, r: -6, c: "#6fa8d6" },
            { x: 24, r: 6, c: "#f2d05b" },
            { x: 32, r: 18, c: "#86b37a" },
          ].map((card) => (
            <g key={card.c} transform={`rotate(${card.r} ${card.x + 4} 34)`}>
              <rect x={card.x} y="9" width="9" height="15" fill="#fff7ea" />
              <rect x={card.x + 1} y="10" width="7" height="13" fill={card.c} />
              <rect x={card.x + 3} y="15" width="3" height="3" fill="#fff7ea" />
            </g>
          ))}
          <rect x="6" y="3" width="36" height="1" fill="#f0a3b5" opacity="0.8" />
        </svg>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="font-display text-xl font-semibold">UNO</h3>
        <p className="text-sm text-ink-soft">Two players. Plato&apos;s rules: stack any draw card on any draw card.</p>
        {record ? <p className="mt-1.5 font-pixel text-sm text-rose-deep">{record}</p> : null}
        <div className="mt-auto pt-3">
          {activeHref ? (
            <Link href={activeHref} className="inline-flex items-center gap-1.5 rounded-full bg-rose px-4 py-2 text-sm font-bold text-white hover:bg-rose-deep">
              <Play size={15} aria-hidden="true" /> Rejoin game
            </Link>
          ) : (
            <button
              type="button"
              disabled={!canPlay || invited}
              onClick={onPlay}
              className="inline-flex items-center gap-1.5 rounded-full bg-rose px-4 py-2 text-sm font-bold text-white hover:bg-rose-deep disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Play size={15} aria-hidden="true" /> {invited ? "Invite sent" : "Play"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
