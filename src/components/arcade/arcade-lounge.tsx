"use client";

import { LampCard } from "@/components/arcade/lamp-card";
import { MiniCards } from "@/components/arcade/mini-cards";
import { Crown, Play } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { asGameKey, gamePath, GAME_NAMES, useArcade, type GameKey } from "@/components/arcade/arcade-provider";
import { SharedRoom } from "@/components/shared-room/shared-room";
import { useRequests } from "@/components/requests/requests-provider";
import { Card, CardTitle } from "@/components/ui/card";
import { timeAgo } from "@/features/arcade/format";
import { type Scoreboard } from "@/features/arcade/uno";
import type { Person, RoomState } from "@/features/room/types";
import { createClient } from "@/lib/supabase/client";

const WHERE_LABEL = { home: "Home", play: "the Arcade", chat: "Chat", elsewhere: "April" } as const;

interface Props {
  me: Person;
  partner: Person | null;
  room: RoomState;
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

export function ArcadeLounge({ me, partner, room, initialScoreboard, reduceMotion }: Props) {
  const { partnerOnline, partnerWhere, activeMatchId, activeGame } = useArcade();
  const { outgoing, send, cancel } = useRequests();
  const board = useScoreboard(initialScoreboard, activeMatchId);
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);

  const partnerName = partner?.displayName ?? "Your person";
  const myWins = board.wins[me.id] ?? 0;
  const theirWins = partner ? (board.wins[partner.id] ?? 0) : 0;
  const invite = outgoing.find((r) => r.kind === "game_invite");
  const seated = partnerWhere === "play";
  const names: Record<string, string> = { [me.id]: me.displayName, ...(partner ? { [partner.id]: partner.displayName } : {}) };

  const deal = useCallback(
    async (game: GameKey = "uno") => {
      setMessage(null);
      const error = await send("game_invite", { game });
      if (error) setMessage(error);
    },
    [send],
  );
  const inviteGame = asGameKey(invite?.payload.game);

  const streak = board.streak && board.streak.n >= 2 ? `${names[board.streak.who] ?? "Someone"}: ${board.streak.n} in a row` : "";
  // What the strip under the scene says, and the one thing you can do about it.
  let status: string;
  let action: { label: string; onClick?: () => void; href?: string; busy?: boolean } | null = null;
  if (!partner) {
    status = "Your person hasn't joined yet. The arcade is more fun with two.";
  } else if (activeMatchId) {
    status = `A game of ${GAME_NAMES[activeGame ?? "uno"]} is on the table.`;
    action = { label: "Rejoin", href: gamePath(activeMatchId, activeGame ?? "uno") };
  } else if (invite) {
    status = `${GAME_NAMES[inviteGame]} invite sent. Waiting for ${partnerName} to sit down…`;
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

  const scoreBlock = partner ? (
    <div className="flex items-center justify-around text-center">
      <Score name={me.displayName} wins={myWins} lead={myWins > theirWins} />
      <span className="font-pixel text-2xl text-ink-faint" aria-hidden="true">
        vs
      </span>
      <Score name={partnerName} wins={theirWins} lead={theirWins > myWins} />
    </div>
  ) : (
    <p className="text-sm text-ink-soft">The score starts when your person joins.</p>
  );

  return (
    <div className="space-y-6">
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,40rem)_minmax(0,1fr)]">
        <section aria-label="The Arcade" className="min-w-0">
          <SharedRoom
            room={room}
            me={me}
            partner={partner}
            reduceMotion={reduceMotion}
            area="arcade"
            board={{
              heading: "RIVALRY",
              rows: partner ? [{ name: me.displayName, wins: myWins }, { name: partnerName, wins: theirWins }] : [{ name: "No rival yet", wins: 0 }],
              note: myWins + theirWins === 0 ? "First game's free" : streak || (myWins === theirWins ? "All square" : `${myWins > theirWins ? me.displayName : partnerName} leads`),
            }}
            onUno={partner ? () => (activeMatchId ? router.push(gamePath(activeMatchId)) : invite ? setMessage("Your invite is already waiting.") : void deal()) : undefined}
            scores={
              <div>
                {scoreBlock}
                {streak ? <p className="mt-2 text-center text-sm font-bold text-rose-deep">{streak}</p> : null}
              </div>
            }
          />
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-dusk px-4 py-3 text-cream shadow-lift">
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
            <p role="alert" className="mt-2 text-sm font-bold text-danger">
              {message}
            </p>
          ) : null}
        </section>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
          <Card>
            <CardTitle>The score</CardTitle>
            <div className="mt-3">{scoreBlock}</div>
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
                    <span className="text-ink-soft">{GAME_NAMES[asGameKey(g.game)]} · {timeAgo(g.finishedAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <section aria-labelledby="games-heading">
        <h2 id="games-heading" className="font-display text-2xl font-semibold">
          Games
        </h2>
        <ul className="mt-3 grid gap-4 md:grid-cols-2">
          <li>
            <UnoCard
              record={partner ? `${me.displayName} ${myWins} · ${theirWins} ${partnerName}` : null}
              activeHref={activeMatchId && activeGame === "uno" ? gamePath(activeMatchId) : null}
              invited={Boolean(invite) && inviteGame === "uno"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "uno")}
              onPlay={() => void deal("uno")}
            />
          </li>
          <li>
            <XoCard
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "xo" ? gamePath(activeMatchId, "xo") : null}
              invited={Boolean(invite) && inviteGame === "xo"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "xo")}
              onPlay={() => void deal("xo")}
            />
          </li>
          <li>
            <LampCard meId={me.id} partnerName={partnerName} canPlay={Boolean(partner)} />
          </li>
          {partner ? <MiniCards meId={me.id} partnerName={partnerName} /> : null}
        </ul>
      </section>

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
function XoCard({ record, activeHref, invited, canPlay, onPlay }: { record: string | null; activeHref: string | null; invited: boolean; canPlay: boolean; onPlay(): void }) {
  return (
    <article className="flex h-full gap-4 rounded-xl border border-linen bg-paper/80 p-3.5 shadow-soft">
      <div className="grid w-28 shrink-0 place-items-center overflow-hidden rounded-lg bg-[#3a2646] sm:w-32" aria-hidden="true">
        <svg viewBox="0 0 48 40" className="h-full w-full" shapeRendering="crispEdges">
          <rect width="48" height="40" fill="#3a2646" />
          <rect x="17" y="6" width="2" height="28" fill="#fff7ea" />
          <rect x="29" y="6" width="2" height="28" fill="#fff7ea" />
          <rect x="7" y="15" width="34" height="2" fill="#fff7ea" />
          <rect x="7" y="25" width="34" height="2" fill="#fff7ea" />
          {[[8, 7], [32, 17], [20, 27]].map(([x, y]) => (
            <g key={`${x}-${y}`} fill="#f0a3b5">
              <rect x={x} y={y} width="2" height="2" />
              <rect x={x + 6} y={y} width="2" height="2" />
              <rect x={x + 3} y={y + 3} width="2" height="2" />
              <rect x={x} y={y + 6} width="2" height="2" />
              <rect x={x + 6} y={y + 6} width="2" height="2" />
            </g>
          ))}
          <rect x="20" y="7" width="6" height="2" fill="#f2c36b" />
          <rect x="20" y="13" width="6" height="2" fill="#f2c36b" />
          <rect x="20" y="7" width="2" height="8" fill="#f2c36b" />
          <rect x="24" y="7" width="2" height="8" fill="#f2c36b" />
        </svg>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="font-display text-xl font-semibold">XO</h3>
        <p className="text-sm text-ink-soft">Three in a row. A two-minute game for the sofa.</p>
        {record ? <p className="mt-1.5 font-pixel text-sm text-rose-deep">{record}</p> : null}
        <div className="mt-auto pt-3">
          {activeHref ? (
            <Link href={activeHref} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-rose px-4 py-2 text-sm font-bold text-white hover:bg-rose-deep">
              <Play size={15} aria-hidden="true" /> Rejoin game
            </Link>
          ) : (
            <button type="button" disabled={!canPlay || invited} onClick={onPlay} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-rose px-4 py-2 text-sm font-bold text-white hover:bg-rose-deep disabled:cursor-not-allowed disabled:opacity-60">
              <Play size={15} aria-hidden="true" /> {invited ? "Invite sent" : "Play"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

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
