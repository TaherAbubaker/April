"use client";

import { STORIES } from "@/features/arcade/dungeon";
import { LampCard } from "@/components/arcade/lamp-card";
import { MiniCards } from "@/components/arcade/mini-cards";
import { Crown, Play } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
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
  const [mineMode, setMineMode] = useState<"duel" | "coop">("duel");
  const [poolMode, setPoolMode] = useState<"normal" | "april">("normal");
  const [osMode, setOsMode] = useState<"coop" | "rival">("coop");
  const [odMode, setOdMode] = useState<"coop" | "rival">("coop");
  const [lrMode, setLrMode] = useState<"coop" | "rival">("coop");
  const [ttMode, setTtMode] = useState<"split" | "race">("split");
  const [ttDiff, setTtDiff] = useState<string>("easy");
  const [sdMode, setSdMode] = useState<"split" | "race">("split");
  const [sdDiff, setSdDiff] = useState<string>("easy");
  const [emMode, setEmMode] = useState<"race" | "turns">("race");
  const [emSrc, setEmSrc] = useState<"built" | "own" | "mix">("built");
  const [emCounts, setEmCounts] = useState<{ mine: number; theirs: number } | null>(null);
  const emSupabase = useMemo(() => createClient(), []);
  useEffect(() => {
    let on = true;
    void emSupabase.rpc("em_own_counts").then(({ data }) => {
      if (on && data) setEmCounts(data as { mine: number; theirs: number });
    });
    return () => { on = false; };
  }, [emSupabase, activeMatchId]);
  const [dgStory, setDgStory] = useState<string>(STORIES[0].key);

  const partnerName = partner?.displayName ?? "Your person";
  const myWins = board.wins[me.id] ?? 0;
  const theirWins = partner ? (board.wins[partner.id] ?? 0) : 0;
  const invite = outgoing.find((r) => r.kind === "game_invite");
  const seated = partnerWhere === "play";
  const names: Record<string, string> = { [me.id]: me.displayName, ...(partner ? { [partner.id]: partner.displayName } : {}) };

  const deal = useCallback(
    async (game: GameKey = "uno", extra: Record<string, string> = {}) => {
      setMessage(null);
      const error = await send("game_invite", { game, ...extra });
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
            cabinetHint={activeMatchId ? "Back to the game" : undefined}
            onUno={partner ? () => (activeMatchId ? router.push(gamePath(activeMatchId, activeGame ?? "uno")) : invite ? setMessage("Your invite is already waiting.") : void deal()) : undefined}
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
            <GameCard
              title="XO"
              blurb="Three in a row. A two-minute game for the sofa."
              bg="#3a2646"
              art={XO_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "xo" ? gamePath(activeMatchId, "xo") : null}
              invited={Boolean(invite) && inviteGame === "xo"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "xo")}
              onPlay={() => void deal("xo")}
            />
          </li>
          <li>
            <GameCard
              title="Rock Paper Scissors"
              blurb="Best of three. Pick in secret, then show."
              bg="#2b2142"
              art={RPS_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "rps" ? gamePath(activeMatchId, "rps") : null}
              invited={Boolean(invite) && inviteGame === "rps"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "rps")}
              onPlay={() => void deal("rps")}
            />
          </li>
          <li>
            <GameCard
              title="4 in a Row"
              blurb="Drop discs, connect four. Sideways, up or diagonal."
              bg="#241b36"
              art={C4_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "c4" ? gamePath(activeMatchId, "c4") : null}
              invited={Boolean(invite) && inviteGame === "c4"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "c4")}
              onPlay={() => void deal("c4")}
            />
          </li>
          <li>
            <GameCard
              title="Dots and Boxes"
              blurb="Close a box, go again. Big 6×6 board."
              bg="#3a2646"
              art={DAB_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "dab" ? gamePath(activeMatchId, "dab") : null}
              invited={Boolean(invite) && inviteGame === "dab"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "dab")}
              onPlay={() => void deal("dab")}
            />
          </li>
          <li>
            <GameCard
              title="Sea Battle"
              blurb="Hide your fleet, then take turns firing."
              bg="#14283d"
              art={SB_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "sb" ? gamePath(activeMatchId, "sb") : null}
              invited={Boolean(invite) && inviteGame === "sb"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "sb")}
              onPlay={() => void deal("sb")}
            />
          </li>
          <li>
            <GameCard
              title="Guess the Person"
              blurb="Pick someone in secret. Ask questions. Name them."
              bg="#241b36"
              art={GP_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "gp" ? gamePath(activeMatchId, "gp") : null}
              invited={Boolean(invite) && inviteGame === "gp"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "gp")}
              onPlay={() => void deal("gp")}
            />
          </li>
          <li>
            <GameCard
              title="Dominoes"
              blurb="Match the ends. Empty your hand first."
              bg="#14221f"
              art={DOM_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "dom" ? gamePath(activeMatchId, "dom") : null}
              invited={Boolean(invite) && inviteGame === "dom"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "dom")}
              onPlay={() => void deal("dom")}
            />
          </li>
          <li>
            <GameCard
              title="Block Blast Battle"
              blurb="Drag blocks, clear lines, send junk across."
              bg="#1a1530"
              art={BB_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "bb" ? gamePath(activeMatchId, "bb") : null}
              invited={Boolean(invite) && inviteGame === "bb"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "bb")}
              onPlay={() => void deal("bb")}
            />
          </li>
          <li>
            <GameCard
              title="Light Fingers"
              blurb="The lid lifts. Steal the diamond first. Three wins."
              bg="#241b36"
              art={LF_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "lf" ? gamePath(activeMatchId, "lf") : null}
              invited={Boolean(invite) && inviteGame === "lf"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "lf")}
              onPlay={() => void deal("lf")}
            />
          </li>
          <li>
            <GameCard
              title="Draw Together"
              blurb="Draw a secret word. They guess. Swap."
              bg="#3a2f2a"
              art={DT_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "dt" ? gamePath(activeMatchId, "dt") : null}
              invited={Boolean(invite) && inviteGame === "dt"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "dt")}
              onPlay={() => void deal("dt")}
            />
          </li>
          <li>
            <GameCard
              title="Folded Friends"
              blurb="Head, fold, body. Unfold a creature together."
              bg="#1b2036"
              art={FF_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "ff" ? gamePath(activeMatchId, "ff") : null}
              invited={Boolean(invite) && inviteGame === "ff"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "ff")}
              onPlay={() => void deal("ff")}
            />
          </li>
          <li>
            <GameCard
              title="Lantern and Map"
              blurb="One walks the dark maze, one sees the map."
              bg="#0d0a18"
              art={LM_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "lm" ? gamePath(activeMatchId, "lm") : null}
              invited={Boolean(invite) && inviteGame === "lm"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "lm")}
              onPlay={() => void deal("lm")}
            />
          </li>
          <li>
            <GameCard
              title="Ludo"
              blurb="Roll, race four tokens home, send theirs back."
              bg="#1b1626"
              art={LD_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "ld" ? gamePath(activeMatchId, "ld") : null}
              invited={Boolean(invite) && inviteGame === "ld"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "ld")}
              onPlay={() => void deal("ld")}
            />
          </li>
          <li>
            <GameCard
              title="Snakes and Ladders"
              blurb="Climb the ladders. Dodge the snakes. Land on 100."
              bg="#16241a"
              art={SL_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "sl" ? gamePath(activeMatchId, "sl") : null}
              invited={Boolean(invite) && inviteGame === "sl"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "sl")}
              onPlay={() => void deal("sl")}
            />
          </li>
          <li>
            <GameCard
              title="Bingo"
              blurb="Balls fly. Fill a line. Shout first."
              bg="#231220"
              art={BG_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "bg" ? gamePath(activeMatchId, "bg") : null}
              invited={Boolean(invite) && inviteGame === "bg"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "bg")}
              onPlay={() => void deal("bg")}
            />
          </li>
          <li>
            <GameCard
              title="Forecast"
              blurb="Riddles, scenes and puzzles. Each holds half. Call the weather together."
              bg="#101c2e"
              art={FS_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "fs" ? gamePath(activeMatchId, "fs") : null}
              invited={Boolean(invite) && inviteGame === "fs"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "fs")}
              onPlay={() => void deal("fs")}
            />
          </li>
          <li>
            <GameCard
              title="Four Seasons"
              blurb="Plant, grow, harvest, survive the frost."
              bg="#14221a"
              art={SN_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "sn" ? gamePath(activeMatchId, "sn") : null}
              invited={Boolean(invite) && inviteGame === "sn"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "sn")}
              onPlay={() => void deal("sn")}
            />
          </li>
          <li>
            <GameCard
              title="Under the Cushion"
              blurb="Hide a note among 20 places. Hot, warm, cold. Find it."
              bg="#231520"
              art={UC_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "uc" ? gamePath(activeMatchId, "uc") : null}
              invited={Boolean(invite) && inviteGame === "uc"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "uc")}
              onPlay={() => void deal("uc")}
            />
          </li>
          <li>
            <GameCard
              title="Runner"
              blurb="Same course, same moment. Dodge, jump, slide. Out-run them."
              bg="#101a30"
              art={RN_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "rn" ? gamePath(activeMatchId, "rn") : null}
              invited={Boolean(invite) && inviteGame === "rn"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "rn")}
              onPlay={() => void deal("rn")}
            />
          </li>
          <li>
            <GameCard
              title="Duet"
              blurb="Each play half a song. Hit your notes. Make music together."
              bg="#1c1030"
              art={DU_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "du" ? gamePath(activeMatchId, "du") : null}
              invited={Boolean(invite) && inviteGame === "du"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "du")}
              onPlay={() => void deal("du")}
            />
          </li>
          <li>
            <GameCard
              title="Pool"
              blurb="8-ball, real rolling balls. Call your shots. Sink the 8."
              bg="#0f1f1a"
              art={PL_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "pl" ? gamePath(activeMatchId, "pl") : null}
              invited={Boolean(invite) && inviteGame === "pl"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "pl")}
              onPlay={() => void deal("pl", { mode: poolMode })}
              extra={
                <div className="mt-2 inline-flex rounded-full bg-black/10 p-0.5 text-xs font-bold" role="group" aria-label="Pool mode">
                  <button key="normal" type="button" aria-pressed={poolMode === "normal"} onClick={() => setPoolMode("normal")} className={`rounded-full px-3 py-1 ${poolMode === "normal" ? "bg-rose text-white" : "text-ink-soft"}`}>Normal</button><button key="april" type="button" aria-pressed={poolMode === "april"} onClick={() => setPoolMode("april")} className={`rounded-full px-3 py-1 ${poolMode === "april" ? "bg-rose text-white" : "text-ink-soft"}`}>April&apos;s</button>
                </div>
              }
            />
          </li>
          <li>
            <GameCard
              title="Minefield"
              blurb={mineMode === "duel" ? "Minesweeper for two. Take turns. Hit a mine and you lose." : "Minesweeper for two. Same board, three shared lives. Clear it together."}
              bg="#151c24"
              art={MS_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "ms" ? gamePath(activeMatchId, "ms") : null}
              invited={Boolean(invite) && inviteGame === "ms"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "ms")}
              onPlay={() => void deal("ms", { mode: mineMode })}
              extra={
                <div className="mt-2 inline-flex rounded-full bg-black/10 p-0.5 text-xs font-bold" role="group" aria-label="Minefield mode">
                  {(["duel", "coop"] as const).map((m) => (
                    <button key={m} type="button" aria-pressed={mineMode === m} onClick={() => setMineMode(m)} className={`rounded-full px-3 py-1 ${mineMode === m ? "bg-rose text-white" : "text-ink-soft"}`}>{m === "duel" ? "Duel" : "Co-op"}</button>
                  ))}
                </div>
              }
            />
          </li>
          <li>
            <GameCard
              title="Harbor Lights"
              blurb="Fog. One of you sees the boats, the other runs the harbour. Talk only in lamp flashes. Invent a language."
              bg="#0e1830"
              art={HL_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "hl" ? gamePath(activeMatchId, "hl") : null}
              invited={Boolean(invite) && inviteGame === "hl"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "hl")}
              onPlay={() => void deal("hl")}
            />
          </li>
          <li>
            <GameCard
              title="The Other Side of the Story"
              blurb="A little mystery. You each saw a different half. Compare notes, name who did it and why."
              bg="#1c1630"
              art={OS_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "os" ? gamePath(activeMatchId, "os") : null}
              invited={Boolean(invite) && inviteGame === "os"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "os")}
              onPlay={() => void deal("os", { mode: osMode })}
              extra={
                <div className="mt-2 inline-flex rounded-full bg-black/10 p-0.5 text-xs font-bold" role="group" aria-label="Story mode">
                  <button key="coop" type="button" aria-pressed={osMode === "coop"} onClick={() => setOsMode("coop")} className={`rounded-full px-3 py-1 ${osMode === "coop" ? "bg-rose text-white" : "text-ink-soft"}`}>Co-op</button><button key="rival" type="button" aria-pressed={osMode === "rival"} onClick={() => setOsMode("rival")} className={`rounded-full px-3 py-1 ${osMode === "rival" ? "bg-rose text-white" : "text-ink-soft"}`}>Rival</button>
                </div>
              }
            />
          </li>
          <li>
            <GameCard
              title="Little Things"
              blurb="Six small themes. Secretly pick one tiny thing for each, then see what the other chose. Every round goes on a shelf in the Museum."
              bg="#26161f"
              art={LT_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "lt" ? gamePath(activeMatchId, "lt") : null}
              invited={Boolean(invite) && inviteGame === "lt"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "lt")}
              onPlay={() => void deal("lt")}
            />
          </li>
          <li>
            <GameCard
              title="Ice Break"
              blurb="A penguin on a little ice platform. Take turns hammering out one block. Whoever makes the penguin fall loses."
              bg="#16314d"
              art={IB_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "ib" ? gamePath(activeMatchId, "ib") : null}
              invited={Boolean(invite) && inviteGame === "ib"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "ib")}
              onPlay={() => void deal("ib")}
            />
          </li>
          <li>
            <GameCard
              title="Mirror Pond"
              blurb="Two fireflies on a dark pond. Follow each other, move as one, then play the strings. Needs headphones and about two minutes."
              bg="#102a38"
              art={MP_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "mp" ? gamePath(activeMatchId, "mp") : null}
              invited={Boolean(invite) && inviteGame === "mp"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "mp")}
              onPlay={() => void deal("mp")}
            />
          </li>
          <li>
            <GameCard
              title="Hush"
              blurb="Lost in a night garden together. You cannot see each other, only hear: a hum, a heartbeat, a call. Three gardens. Needs headphones."
              bg="#0c211a"
              art={HU_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "hu" ? gamePath(activeMatchId, "hu") : null}
              invited={Boolean(invite) && inviteGame === "hu"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "hu")}
              onPlay={() => void deal("hu")}
            />
          </li>
          <li>
            <GameCard
              title="Dungeon Tales"
              blurb="A written adventure for two. Pick a class each, choose in secret, roll the dice when you disagree. Every story has several endings."
              bg="#1c1428"
              art={DG_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "dg" ? gamePath(activeMatchId, "dg") : null}
              invited={Boolean(invite) && inviteGame === "dg"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "dg")}
              onPlay={() => void deal("dg", { story: dgStory })}
              extra={
                <label className="mt-2 block text-xs font-bold text-ink-soft">
                  Story
                  <select value={dgStory} onChange={(e) => setDgStory(e.target.value)} className="ml-2 max-w-full rounded-lg border border-linen bg-paper px-2 py-1 text-sm font-normal text-ink">
                    {STORIES.map((st) => <option key={st.key} value={st.key}>{st.title} (~{st.minutes} min)</option>)}
                  </select>
                </label>
              }
            />
          </li>
          <li>
            <GameCard
              title="Tents and Trees"
              blurb={ttMode === "split" ? "A camping puzzle for two. You see only the row numbers, they see only the column numbers. Talk it out." : "Same puzzle each, every number visible. First to pitch every tent wins."}
              bg="#12281a"
              art={TT_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "tt" ? gamePath(activeMatchId, "tt") : null}
              invited={Boolean(invite) && inviteGame === "tt"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "tt")}
              onPlay={() => void deal("tt", { mode: ttMode, diff: ttDiff })}
              extra={
                <div className="mt-2 space-y-1.5">
                  <Seg label="Tents mode" value={ttMode} onChange={(v) => setTtMode(v as "split" | "race")} options={[["split", "Split clues"], ["race", "Race"]]} />
                  <Seg label="Tents size" value={ttDiff} onChange={setTtDiff} options={[["easy", "6x6"], ["medium", "8x8"], ["hard", "10x10"]]} />
                </div>
              }
            />
          </li>
          <li>
            <GameCard
              title="Sudoku"
              blurb={sdMode === "split" ? "Sudoku for two. One of you places only odd digits, the other only even. One shared board." : "Same puzzle each, your own board. First correct grid wins."}
              bg="#16203a"
              art={SD_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "sd" ? gamePath(activeMatchId, "sd") : null}
              invited={Boolean(invite) && inviteGame === "sd"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "sd")}
              onPlay={() => void deal("sd", { mode: sdMode, diff: sdDiff })}
              extra={
                <div className="mt-2 space-y-1.5">
                  <Seg label="Sudoku mode" value={sdMode} onChange={(v) => setSdMode(v as "split" | "race")} options={[["split", "Odd and Even"], ["race", "Race"]]} />
                  <Seg label="Sudoku level" value={sdDiff} onChange={setSdDiff} options={[["mini", "Mini 6x6"], ["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]]} />
                </div>
              }
            />
          </li>
          <li>
            <GameCard
              title="The Long Road"
              blurb={lrMode === "coop" ? "Walk from Greenmere to the Ember Keep together. Fight, camp, share cards, and fell the Wyrm before dusk." : "Same road, one crown. Race to the Keep and be first to land two hits on the Ember Wyrm."}
              bg="#1f2012"
              art={LR_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "lr" ? gamePath(activeMatchId, "lr") : null}
              invited={Boolean(invite) && inviteGame === "lr"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "lr")}
              onPlay={() => void deal("lr", { mode: lrMode })}
              extra={
                <div className="mt-2 space-y-1.5">
                  <Seg label="Road mode" value={lrMode} onChange={(v) => setLrMode(v as "coop" | "rival")} options={[["coop", "Co-op"], ["rival", "Rival"]]} />
                </div>
              }
            />
          </li>
          <li>
            <GameCard
              title="The Land of Oddments"
              blurb={odMode === "coop" ? "Five odd realms, ten strange meetings. Each of you secretly picks Brave, Clever or Silly. Share six hearts and bring the pie home." : "Same odd road, secret picks. Whoever gathers the most glee and trinkets wins."}
              bg="#2a1634"
              art={OD_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "od" ? gamePath(activeMatchId, "od") : null}
              invited={Boolean(invite) && inviteGame === "od"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "od")}
              onPlay={() => void deal("od", { mode: odMode })}
              extra={
                <div className="mt-2 space-y-1.5">
                  <Seg label="Oddments mode" value={odMode} onChange={(v) => setOdMode(v as "coop" | "rival")} options={[["coop", "Co-op"], ["rival", "Rival"]]} />
                </div>
              }
            />
          </li>
          <li>
            <GameCard
              title="Know Your Person"
              blurb="Twelve rounds of how well do you really know me. Write your own questions, even with a photo, and guess each other's answers."
              bg="#2a1a14"
              art={KP_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "kp" ? gamePath(activeMatchId, "kp") : null}
              invited={Boolean(invite) && inviteGame === "kp"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "kp")}
              onPlay={() => void deal("kp", {})}
            />
          </li>
          <li>
            <GameCard
              title="Starlight"
              blurb="You can see your partner's stars but not your own. Trade clues, play them in order, and light five constellations before the storms come."
              bg="#0b1330"
              art={ST_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "st" ? gamePath(activeMatchId, "st") : null}
              invited={Boolean(invite) && inviteGame === "st"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "st")}
              onPlay={() => void deal("st", {})}
            />
          </li>
          <li>
            <GameCard
              title="Bakery Wars"
              blurb="Two rival bakeries, one counter. Build a deck of ingredients, buy from the market and race to bake the customers' orders first. First to 25 points wins."
              bg="#2a1a0c"
              art={BW_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "bw" ? gamePath(activeMatchId, "bw") : null}
              invited={Boolean(invite) && inviteGame === "bw"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "bw")}
              onPlay={() => void deal("bw", {})}
            />
          </li>
          <li>
            <GameCard
              title="Cat Burglar"
              blurb="A heist for two. One of you sees the vault, the other holds Lucky's Manual. Talk each lock open before the guard gets home."
              bg="#0b0e1c"
              art={CB_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "cb" ? gamePath(activeMatchId, "cb") : null}
              invited={Boolean(invite) && inviteGame === "cb"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "cb")}
              onPlay={() => void deal("cb", {})}
            />
          </li>
          <li>
            <GameCard
              title="Emoji Riddles"
              blurb="Read a row of emojis and name what it means. Use our built-in puzzles, write puzzles for each other, or both. Best score wins."
              bg="#2a1740"
              art={EM_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "em" ? gamePath(activeMatchId, "em") : null}
              invited={Boolean(invite) && inviteGame === "em"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "em") && !(emSrc === "own" && (!emCounts || emCounts.mine < 3 || emCounts.theirs < 3))}
              onPlay={() => void deal("em", { mode: emMode, diff: emSrc })}
              extra={
                <div className="mt-2 space-y-1.5">
                  <Seg label="Format" value={emMode} onChange={(v) => setEmMode(v as "race" | "turns")} options={[["race", "Race"], ["turns", "Turns"]]} />
                  <Seg label="Puzzles" value={emSrc} onChange={(v) => setEmSrc(v as "built" | "own" | "mix")} options={[["built", "Built-in"], ["own", "Our own"], ["mix", "Mixed"]]} />
                  <p className="text-xs text-ink-soft">
                    {emSrc !== "built" && emCounts ? `You wrote ${emCounts.mine}, ${partnerName} wrote ${emCounts.theirs}. ${emSrc === "own" && (emCounts.mine < 3 || emCounts.theirs < 3) ? "Each of you needs 3 for Our own." : ""} ` : ""}
                    <Link href="/play/emoji" className="font-bold text-rose-deep underline">Write puzzles</Link>
                  </p>
                </div>
              }
            />
          </li>
          <li>
            <GameCard
              title="Moonlit Market"
              blurb="A night market for two. Collect sets of goods, swap with the stalls and sell at the right moment. Greed pays more, until the prices fall. Best of three nights."
              bg="#150f2e"
              art={MM_ART}
              record={partner ? `${me.displayName} ${board.wins[me.id] ?? 0} · ${board.wins[partner.id] ?? 0} ${partnerName} (all games)` : null}
              activeHref={activeMatchId && activeGame === "mm" ? gamePath(activeMatchId, "mm") : null}
              invited={Boolean(invite) && inviteGame === "mm"}
              canPlay={Boolean(partner) && !(activeMatchId && activeGame !== "mm")}
              onPlay={() => void deal("mm", {})}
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

type CardProps = { record: string | null; activeHref: string | null; invited: boolean; canPlay: boolean; onPlay(): void };

/** A cabinet card: pixel poster on the left, name, blurb and a Play button on the right. */
function GameCard({ title, blurb, bg, art, record, activeHref, invited, canPlay, onPlay, extra }: CardProps & { title: string; blurb: string; bg: string; art: ReactNode; extra?: ReactNode }) {
  return (
    <article className="flex h-full gap-4 rounded-xl border border-linen bg-paper/80 p-3.5 shadow-soft">
      <div className="grid w-28 shrink-0 place-items-center overflow-hidden rounded-lg sm:w-32" style={{ background: bg }} aria-hidden="true">
        <svg viewBox="0 0 48 40" className="h-full w-full" shapeRendering="crispEdges">
          <rect width="48" height="40" fill={bg} />
          {art}
        </svg>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="font-display text-xl font-semibold">{title}</h3>
        <p className="text-sm text-ink-soft">{blurb}</p>
        {record ? <p className="mt-1.5 font-pixel text-sm text-rose-deep">{record}</p> : null}
        {extra}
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

const XO_ART = (
  <>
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
  </>
);

const RPS_ART = (
  <>
    {/* rock, paper, scissors in three little tiles */}
    <rect x="4" y="12" width="12" height="16" fill="#4a3a66" />
    <rect x="7" y="16" width="6" height="8" fill="#9a8fb0" />
    <rect x="8" y="15" width="4" height="1" fill="#b9afcc" />
    <rect x="18" y="8" width="12" height="16" fill="#4a3a66" />
    <rect x="20" y="10" width="8" height="12" fill="#fff7ea" />
    <rect x="21" y="13" width="6" height="1" fill="#d8c9b0" />
    <rect x="21" y="16" width="6" height="1" fill="#d8c9b0" />
    <rect x="32" y="14" width="12" height="16" fill="#4a3a66" />
    <rect x="35" y="16" width="2" height="8" fill="#f0a3b5" />
    <rect x="39" y="16" width="2" height="8" fill="#f0a3b5" />
    <rect x="36" y="24" width="4" height="3" fill="#f2c36b" />
    <rect x="10" y="33" width="28" height="2" fill="#f2c36b" opacity="0.6" />
  </>
);

const C4_ART = (
  <>
    <rect x="6" y="5" width="36" height="30" fill="#3d63a8" />
    {Array.from({ length: 5 }, (_, r) =>
      Array.from({ length: 6 }, (_, c) => {
        const red = (r === 4 && (c === 1 || c === 3)) || (r === 3 && c === 2) || (r === 2 && c === 3);
        const yel = (r === 4 && (c === 2 || c === 4)) || (r === 3 && c === 3);
        return <rect key={`${r}-${c}`} x={8 + c * 6} y={7 + r * 6} width="4" height="4" fill={red ? "#e0645a" : yel ? "#f2d05b" : "#241b36"} />;
      }),
    )}
    <rect x="4" y="35" width="4" height="3" fill="#2b4a82" />
    <rect x="40" y="35" width="4" height="3" fill="#2b4a82" />
  </>
);

const SB_ART = (
  <>
    <rect x="0" y="22" width="48" height="18" fill="#1f4d72" />
    <rect x="0" y="22" width="48" height="2" fill="#4f8fb8" />
    {[[4, 28], [14, 31], [30, 29], [38, 33]].map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="6" height="1" fill="#4f8fb8" />)}
    <rect x="9" y="16" width="26" height="6" fill="#9aa7b8" />
    <rect x="12" y="12" width="10" height="4" fill="#b9c4d2" />
    <rect x="16" y="8" width="2" height="4" fill="#d8e0ea" />
    <rect x="26" y="13" width="2" height="3" fill="#d8e0ea" />
    <rect x="9" y="20" width="26" height="2" fill="#6e7a8c" />
    <rect x="37" y="10" width="2" height="2" fill="#ff8a5c" />
    <rect x="35" y="12" width="6" height="2" fill="#ff8a5c" opacity="0.7" />
    <rect x="38" y="6" width="1" height="4" fill="#ffd76a" />
    <rect x="6" y="6" width="3" height="3" fill="#ffffff" opacity="0.7" />
  </>
);

const GP_ART = (
  <>
    {[[3, 6, "#f5d0b0", "#2a2230"], [18, 6, "#d9a37a", "#c8553d"], [33, 6, "#8d5a3b", "#e8c46a"], [3, 24, "#d9a37a", "#6b4428"], [18, 24, "#f5d0b0", "#b8b8c4"], [33, 24, "#8d5a3b", "#2a2230"]].map(([x, y, skin, hair], i) => (
      <g key={i}>
        <rect x={Number(x)} y={Number(y)} width="12" height="14" fill="#2b2142" />
        <rect x={Number(x) + 2} y={Number(y) + 3} width="8" height="9" fill={String(skin)} />
        <rect x={Number(x) + 2} y={Number(y) + 1} width="8" height="3" fill={String(hair)} />
        <rect x={Number(x) + 4} y={Number(y) + 6} width="1" height="1" fill="#241b36" />
        <rect x={Number(x) + 7} y={Number(y) + 6} width="1" height="1" fill="#241b36" />
      </g>
    ))}
    <rect x="31" y="2" width="2" height="2" fill="#f2c36b" />
    <rect x="30" y="3" width="4" height="1" fill="#f2c36b" />
  </>
);

const DOM_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#1b4a40" />
    {[[4, 6, 0], [20, 6, 1], [12, 22, 2], [28, 22, 3]].map(([x, y, k]) => (
      <g key={`${x}-${y}`}>
        <rect x={Number(x)} y={Number(y)} width="16" height="9" fill="#241b36" />
        <rect x={Number(x) + 1} y={Number(y) + 1} width="14" height="7" fill="#f6ecd8" />
        <rect x={Number(x) + 7} y={Number(y) + 2} width="2" height="5" fill="#c9b99a" />
        <rect x={Number(x) + 3} y={Number(y) + 3} width="2" height="2" fill="#2a2230" />
        <rect x={Number(x) + 11} y={Number(y) + 2} width="2" height="2" fill="#2a2230" />
        <rect x={Number(x) + 11} y={Number(y) + 5} width="2" height="2" fill="#2a2230" />
        {Number(k) % 2 === 0 ? <rect x={Number(x) + 4} y={Number(y) + 5} width="2" height="2" fill="#2a2230" /> : null}
      </g>
    ))}
  </>
);

const BB_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#1a1530" />
    {Array.from({ length: 6 }, (_, r) =>
      Array.from({ length: 6 }, (_, c) => {
        const cols = ["#e0645a", "#f2c36b", "#86b37a", "#6fa8d6", "#c58adf"];
        const filled = (r * 3 + c * 5) % 7 < 3 || r > 3;
        return <rect key={`${r}-${c}`} x={6 + c * 6} y={3 + r * 6} width="5" height="5" fill={filled ? cols[(r + c) % 5] : "#2b2142"} />;
      }),
    )}
  </>
);

const LD_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#1b1626" />
    <rect x="17" y="2" width="14" height="36" fill="#fff3dc" />
    <rect x="6" y="13" width="36" height="14" fill="#fff3dc" />
    <rect x="19" y="4" width="10" height="3" fill="#4f8fe0" opacity="0.6" />
    <rect x="19" y="33" width="10" height="3" fill="#e0524d" opacity="0.6" />
    <rect x="8" y="15" width="3" height="3" fill="#e0524d" />
    <rect x="12" y="15" width="3" height="3" fill="#e0524d" />
    <rect x="34" y="22" width="3" height="3" fill="#4f8fe0" />
    <rect x="38" y="22" width="3" height="3" fill="#4f8fe0" />
    <rect x="21" y="17" width="6" height="6" fill="#f2c94c" />
    <rect x="22" y="18" width="1" height="1" fill="#2b2233" />
    <rect x="25" y="21" width="1" height="1" fill="#2b2233" />
  </>
);

const SL_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#16241a" />
    {Array.from({ length: 5 }, (_, r) =>
      Array.from({ length: 6 }, (_, c) => <rect key={`${r}-${c}`} x={6 + c * 6} y={4 + r * 6} width="6" height="6" fill={(r + c) % 2 ? "#f6e3c0" : "#fff3dc"} />),
    )}
    <rect x="12" y="6" width="1" height="22" fill="#8a5a34" />
    <rect x="16" y="6" width="1" height="22" fill="#8a5a34" />
    <rect x="12" y="10" width="5" height="1" fill="#8a5a34" />
    <rect x="12" y="16" width="5" height="1" fill="#8a5a34" />
    <rect x="12" y="22" width="5" height="1" fill="#8a5a34" />
    <rect x="30" y="8" width="3" height="3" fill="#2f7d4f" />
    <rect x="28" y="11" width="3" height="5" fill="#6fcf97" />
    <rect x="30" y="16" width="3" height="5" fill="#2f7d4f" />
    <rect x="28" y="21" width="3" height="5" fill="#6fcf97" />
    <rect x="22" y="26" width="4" height="4" fill="#f0a3b5" />
  </>
);

const FS_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#101c2e" />
    <circle cx="14" cy="13" r="6" fill="#f2c94c" />
    <rect x="22" y="8" width="20" height="8" fill="#b8c4d6" />
    <rect x="26" y="5" width="12" height="6" fill="#d6deea" />
    {[[24, 20], [30, 22], [36, 20], [27, 27], [33, 29]].map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="2" height="5" fill="#56ccf2" />)}
    <rect x="6" y="28" width="10" height="2" fill="#6fcf97" />
    <rect x="9" y="32" width="12" height="2" fill="#6fcf97" />
  </>
);

const SN_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#14221a" />
    {Array.from({ length: 5 }, (_, r) =>
      Array.from({ length: 6 }, (_, c) => {
        const on = (r * 6 + c) % 5;
        return <rect key={`${r}-${c}`} x={6 + c * 6} y={5 + r * 6} width="5" height="5" fill={on === 0 ? "#f0a3b5" : on === 2 ? "#f2c36b" : on === 4 ? "#bfe4ff" : "#2f5a3f"} />;
      }),
    )}
  </>
);

const HL_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#0e1830" />
    <rect x="0" y="26" width="48" height="14" fill="#1d4468" />
    <rect x="36" y="8" width="5" height="20" fill="#efe6d6" />
    <rect x="35" y="5" width="7" height="4" fill="#f6d24a" />
    <polygon points="35,7 8,3 8,12" fill="#f6d24a" opacity="0.35" />
    <rect x="10" y="22" width="12" height="4" fill="#c46a3a" />
    <rect x="14" y="16" width="2" height="6" fill="#efe6d6" />
    <rect x="16" y="17" width="5" height="4" fill="#efe6d6" />
  </>
);

function Seg({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <div className="flex flex-wrap rounded-full bg-black/10 p-0.5 text-xs font-bold" role="group" aria-label={label}>
      {options.map(([k, t]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={`rounded-full px-3 py-1 ${value === k ? "bg-rose text-white" : "text-ink-soft"}`}>{t}</button>
      ))}
    </div>
  );
}

const TT_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#12281a" />
    <rect x="0" y="30" width="48" height="10" fill="#2a5a34" />
    <rect x="6" y="12" width="4" height="18" fill="#5a3a22" />
    <polygon points="8,4 15,18 1,18" fill="#3f8a4a" />
    <polygon points="8,10 17,24 -1,24" fill="#4aa058" />
    <polygon points="30,30 38,16 46,30" fill="#d9a45a" />
    <polygon points="38,22 42,30 34,30" fill="#7a4a22" />
    <rect x="22" y="6" width="3" height="3" fill="#ffd36a" />
  </>
);

const ST_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#0b1330" />
    <rect x="8" y="10" width="3" height="3" fill="#f4c542" />
    <rect x="20" y="6" width="3" height="3" fill="#c9d4e8" />
    <rect x="30" y="16" width="3" height="3" fill="#f06292" />
    <rect x="16" y="22" width="3" height="3" fill="#4fc3f7" />
    <rect x="36" y="28" width="3" height="3" fill="#81c784" />
    <rect x="10" y="11" width="10" height="1" fill="#3a4a8a" />
    <rect x="22" y="9" width="1" height="8" fill="#3a4a8a" />
    <rect x="17" y="24" width="1" height="2" fill="#3a4a8a" />
  </>
);

const EM_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#2a1740" />
    <rect x="5" y="9" width="11" height="11" fill="#fff1d6" />
    <rect x="18" y="9" width="11" height="11" fill="#f5c46b" />
    <rect x="31" y="9" width="11" height="11" fill="#f0a3b5" />
    <rect x="8" y="12" width="2" height="2" fill="#3b2c30" />
    <rect x="12" y="12" width="2" height="2" fill="#3b2c30" />
    <rect x="9" y="16" width="4" height="1" fill="#3b2c30" />
    <rect x="22" y="12" width="3" height="5" fill="#3b2c30" />
    <rect x="35" y="11" width="4" height="3" fill="#b84568" />
    <rect x="5" y="27" width="6" height="2" fill="#fff" />
    <rect x="13" y="27" width="6" height="2" fill="#fff" />
    <rect x="21" y="27" width="6" height="2" fill="#f5c46b" />
    <rect x="29" y="27" width="6" height="2" fill="#fff" />
    <rect x="37" y="27" width="5" height="2" fill="#fff" />
  </>
);

const MM_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#150f2e" />
    <rect x="32" y="5" width="8" height="8" fill="#f4efd0" />
    <rect x="35" y="5" width="5" height="8" fill="#150f2e" />
    <rect x="4" y="22" width="40" height="3" fill="#7a4a22" />
    <rect x="6" y="14" width="10" height="8" fill="#c9a0ff" />
    <rect x="19" y="16" width="9" height="6" fill="#f2a93b" />
    <rect x="31" y="17" width="10" height="5" fill="#8fe0d0" />
    <rect x="6" y="25" width="3" height="10" fill="#4a2a12" />
    <rect x="39" y="25" width="3" height="10" fill="#4a2a12" />
  </>
);

const CB_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#0b0e1c" />
    <rect x="9" y="8" width="30" height="26" fill="#4a5470" />
    <rect x="12" y="11" width="24" height="20" fill="#2c334a" />
    <rect x="21" y="17" width="6" height="6" fill="#ffd36a" />
    <rect x="23" y="23" width="2" height="4" fill="#ffd36a" />
    <rect x="4" y="4" width="4" height="4" fill="#e8e0c8" />
    <rect x="38" y="30" width="6" height="4" fill="#d98a3a" />
    <rect x="41" y="28" width="2" height="2" fill="#d98a3a" />
  </>
);

const BW_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#2a1a0c" />
    <rect x="6" y="22" width="36" height="12" fill="#7a4a22" />
    <rect x="8" y="14" width="14" height="10" fill="#e8b36a" />
    <rect x="10" y="12" width="10" height="3" fill="#f6d9a0" />
    <rect x="26" y="16" width="12" height="8" fill="#a5522a" />
    <rect x="28" y="14" width="8" height="3" fill="#f06292" />
    <rect x="6" y="34" width="36" height="2" fill="#4a2a12" />
  </>
);

const KP_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#2a1a14" />
    <rect x="8" y="8" width="14" height="14" fill="#f2c27a" />
    <rect x="10" y="10" width="10" height="10" fill="#8a5a3a" />
    <rect x="26" y="14" width="14" height="14" fill="#e8a0b8" />
    <rect x="28" y="16" width="10" height="10" fill="#7a3a5a" />
    <rect x="21" y="29" width="6" height="3" fill="#f4e6a0" />
    <rect x="22" y="26" width="4" height="3" fill="#f4e6a0" />
  </>
);

const OD_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#2a1634" />
    <rect x="30" y="5" width="8" height="8" fill="#f4e6a0" />
    <rect x="32" y="5" width="6" height="8" fill="#2a1634" />
    <rect x="0" y="30" width="48" height="10" fill="#c85a8a" />
    <rect x="6" y="22" width="12" height="8" fill="#f2c27a" />
    <rect x="8" y="19" width="8" height="3" fill="#e0a050" />
    <rect x="24" y="24" width="4" height="6" fill="#6ac0a0" />
    <rect x="20" y="26" width="4" height="4" fill="#6ac0a0" />
    <rect x="36" y="20" width="3" height="10" fill="#f4f0e8" />
  </>
);

const LR_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#1f2012" />
    <rect x="0" y="28" width="48" height="12" fill="#2f3a1c" />
    <rect x="4" y="30" width="6" height="3" fill="#c8a35a" />
    <rect x="12" y="27" width="6" height="3" fill="#c8a35a" />
    <rect x="20" y="24" width="6" height="3" fill="#c8a35a" />
    <rect x="28" y="21" width="6" height="3" fill="#c8a35a" />
    <rect x="36" y="14" width="8" height="12" fill="#6a3a3a" />
    <rect x="38" y="10" width="4" height="4" fill="#a83a2a" />
    <rect x="22" y="20" width="3" height="4" fill="#f4d6a0" />
  </>
);

const SD_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#16203a" />
    <rect x="9" y="6" width="30" height="30" fill="#fbf6ea" />
    <rect x="19" y="6" width="1" height="30" fill="#6b5a46" />
    <rect x="29" y="6" width="1" height="30" fill="#6b5a46" />
    <rect x="9" y="16" width="30" height="1" fill="#6b5a46" />
    <rect x="9" y="26" width="30" height="1" fill="#6b5a46" />
    <rect x="12" y="9" width="3" height="4" fill="#3a64a8" />
    <rect x="23" y="19" width="3" height="4" fill="#3a64a8" />
    <rect x="33" y="29" width="3" height="4" fill="#3a64a8" />
    <rect x="22" y="9" width="3" height="4" fill="#c85a5a" />
  </>
);

const DG_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#1c1428" />
    <rect x="0" y="30" width="48" height="10" fill="#2f2440" />
    <rect x="8" y="14" width="14" height="16" fill="#46385a" />
    <rect x="8" y="11" width="4" height="3" fill="#46385a" />
    <rect x="18" y="11" width="4" height="3" fill="#46385a" />
    <rect x="12" y="20" width="6" height="10" fill="#120c1a" />
    <rect x="30" y="18" width="2" height="12" fill="#c9c2d6" />
    <rect x="28" y="22" width="6" height="2" fill="#ffd36a" />
    <rect x="38" y="8" width="4" height="4" fill="#ffd36a" opacity="0.8" />
    <rect x="30" y="8" width="1" height="1" fill="#fff7ea" />
    <rect x="24" y="5" width="1" height="1" fill="#fff7ea" />
  </>
);

const HU_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#0c211a" />
    <rect x="4" y="6" width="10" height="9" fill="#1f5a3a" />
    <rect x="34" y="24" width="10" height="9" fill="#1f5a3a" />
    <rect x="18" y="28" width="8" height="6" fill="#1f5a3a" />
    <rect x="10" y="22" width="5" height="5" fill="#ff8fa8" opacity="0.35" />
    <rect x="11" y="23" width="3" height="3" fill="#ffe3ea" />
    <rect x="31" y="10" width="5" height="5" fill="#ffd36a" opacity="0.35" />
    <rect x="32" y="11" width="3" height="3" fill="#fff3c4" />
    <rect x="18" y="17" width="2" height="2" fill="#ffd36a" opacity="0.7" />
    <rect x="23" y="14" width="2" height="2" fill="#ffd36a" opacity="0.5" />
    <rect x="27" y="12" width="1" height="1" fill="#ffd36a" opacity="0.4" />
  </>
);

const MP_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#102a38" />
    <rect x="0" y="26" width="48" height="14" fill="#1d4a5a" />
    <rect x="6" y="28" width="12" height="4" fill="#2f6b54" />
    <rect x="30" y="31" width="10" height="3" fill="#2f6b54" />
    <rect x="14" y="12" width="5" height="5" fill="#ff8fa8" opacity="0.35" />
    <rect x="15" y="13" width="3" height="3" fill="#fffbe8" />
    <rect x="30" y="18" width="5" height="5" fill="#ffd36a" opacity="0.35" />
    <rect x="31" y="19" width="3" height="3" fill="#fffbe8" />
    <rect x="21" y="15" width="1" height="1" fill="#ffd36a" opacity="0.6" />
    <rect x="24" y="17" width="1" height="1" fill="#ffd36a" opacity="0.6" />
    <rect x="27" y="18" width="1" height="1" fill="#ffd36a" opacity="0.6" />
  </>
);

const IB_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#16314d" />
    <rect x="0" y="30" width="48" height="10" fill="#1c4a6e" />
    <rect x="8" y="22" width="32" height="8" fill="#bfe6f5" />
    <rect x="8" y="22" width="32" height="2" fill="#effbff" />
    <rect x="16" y="26" width="2" height="4" fill="#7fbad6" />
    <rect x="30" y="24" width="2" height="6" fill="#7fbad6" />
    <rect x="20" y="10" width="8" height="12" fill="#1d2433" />
    <rect x="22" y="13" width="4" height="8" fill="#fff7ea" />
    <rect x="22" y="11" width="1" height="1" fill="#fff7ea" />
    <rect x="25" y="11" width="1" height="1" fill="#fff7ea" />
    <rect x="23" y="12" width="2" height="1" fill="#f2a03a" />
    <rect x="36" y="8" width="3" height="3" fill="#fff7ea" opacity="0.7" />
  </>
);

const LT_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#26161f" />
    <rect x="4" y="26" width="40" height="3" fill="#8a5a3c" />
    <rect x="9" y="17" width="8" height="2" fill="#e0627a" />
    <rect x="8" y="19" width="10" height="3" fill="#e0627a" />
    <rect x="10" y="22" width="6" height="4" fill="#e0627a" />
    <polygon points="24,12 26,18 32,18 27,22 29,28 24,24 19,28 21,22 16,18 22,18" fill="#f2c24f" transform="translate(4 -3)" />
    <rect x="34" y="18" width="8" height="8" fill="#6fa8d6" />
    <rect x="36" y="20" width="4" height="4" fill="#fff7ea" />
    <rect x="12" y="6" width="3" height="3" fill="#fff7ea" opacity="0.7" />
    <rect x="35" y="8" width="2" height="2" fill="#fff7ea" opacity="0.7" />
  </>
);

const OS_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#1c1630" />
    <circle cx="19" cy="18" r="9" fill="none" stroke="#f6d24a" strokeWidth="2.5" />
    <rect x="25" y="24" width="3" height="10" fill="#f6d24a" transform="rotate(-40 26 28)" />
    <rect x="30" y="8" width="10" height="3" fill="#e0627a" />
    <rect x="30" y="14" width="8" height="2" fill="#efe6d6" />
    <rect x="9" y="28" width="12" height="3" fill="#6a4a8a" />
    <rect x="16" y="14" width="3" height="3" fill="#efe6d6" />
  </>
);

const MS_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#151c24" />
    {[0, 1, 2, 3].map((r) => [0, 1, 2, 3, 4].map((c) => <rect key={`${r}-${c}`} x={5 + c * 8} y={4 + r * 8} width="7" height="7" fill={(r + c) % 3 === 0 ? "#efe6d6" : "#7a8aa2"} />))}
    <rect x="21" y="12" width="3" height="3" fill="#d8362f" />
    <rect x="29" y="20" width="3" height="3" fill="#2f5fd0" />
    <circle cx="14.5" cy="27.5" r="2.6" fill="#161616" />
    <rect x="38" y="28" width="2" height="5" fill="#e0627a" />
  </>
);

const RN_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#101a30" />
    <polygon points="20,10 28,10 44,40 4,40" fill="#2d3f66" />
    <rect x="22" y="12" width="1" height="28" fill="#6f86b8" />
    <rect x="26" y="12" width="1" height="28" fill="#6f86b8" />
    <rect x="21" y="22" width="6" height="3" fill="#e0627a" />
    <rect x="22" y="26" width="5" height="9" fill="#f2c36b" />
    <rect x="23" y="20" width="3" height="3" fill="#f2d0a8" />
    <rect x="8" y="30" width="4" height="4" fill="#f6d24a" />
  </>
);

const DU_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#1c1030" />
    <rect x="8" y="8" width="8" height="5" fill="#f0a3b5" />
    <rect x="20" y="16" width="8" height="5" fill="#f2c36b" />
    <rect x="32" y="24" width="8" height="5" fill="#8fd3c0" />
    <rect x="8" y="30" width="32" height="3" fill="#7a5ab0" />
    <rect x="14" y="6" width="2" height="22" fill="#4a3870" />
  </>
);

const PL_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#0f1f1a" />
    <rect x="4" y="8" width="40" height="26" fill="#2f7a55" />
    <rect x="4" y="8" width="40" height="3" fill="#6b4a2a" />
    <rect x="4" y="31" width="40" height="3" fill="#6b4a2a" />
    <circle cx="14" cy="20" r="3" fill="#fff7ea" />
    <circle cx="30" cy="18" r="3" fill="#e0627a" />
    <circle cx="35" cy="22" r="3" fill="#f2c36b" />
    <circle cx="30" cy="26" r="3" fill="#111" />
  </>
);

const UC_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#231520" />
    <rect x="8" y="16" width="32" height="14" fill="#c2415a" />
    <rect x="8" y="14" width="32" height="4" fill="#e0627a" />
    <rect x="18" y="8" width="14" height="10" fill="#fff7e8" transform="rotate(-8 25 13)" />
    <rect x="20" y="10" width="8" height="1" fill="#c2415a" transform="rotate(-8 25 13)" />
    <rect x="20" y="13" width="10" height="1" fill="#c2415a" transform="rotate(-8 25 13)" />
    <rect x="8" y="30" width="32" height="3" fill="#3a2646" />
  </>
);

const BG_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#231220" />
    <rect x="8" y="14" width="32" height="22" fill="#fff7e8" />
    {Array.from({ length: 4 }, (_, r) =>
      Array.from({ length: 5 }, (_, c) => <rect key={`${r}-${c}`} x={10 + c * 6} y={16 + r * 5} width="5" height="4" fill={(r * 5 + c) % 4 === 0 ? "#f0a3b5" : "#ffffff"} />),
    )}
    <rect x="8" y="14" width="32" height="2" fill="#c2415a" />
    <circle cx="14" cy="8" r="5" fill="#fff7e8" stroke="#f2c94c" strokeWidth="1.5" />
    <rect x="12" y="6" width="4" height="4" fill="#c2415a" />
    <circle cx="30" cy="6" r="3" fill="#fff7e8" stroke="#6fcf97" strokeWidth="1" />
    <circle cx="38" cy="9" r="3" fill="#fff7e8" stroke="#56ccf2" strokeWidth="1" />
  </>
);

const DT_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#3a2f2a" />
    <rect x="6" y="5" width="36" height="30" fill="#fff7e8" />
    <rect x="12" y="22" width="10" height="9" fill="#e0524d" />
    <rect x="14" y="18" width="6" height="4" fill="#e0524d" />
    <rect x="26" y="12" width="3" height="19" fill="#8d5a3b" />
    <rect x="22" y="8" width="11" height="7" fill="#6fcf97" />
    <rect x="31" y="22" width="8" height="2" fill="#56ccf2" />
    <rect x="34" y="26" width="8" height="2" fill="#f2c94c" transform="rotate(-20 38 27)" />
    <rect x="36" y="3" width="3" height="14" fill="#f2994a" transform="rotate(35 37 10)" />
  </>
);

const FF_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#1b2036" />
    <rect x="12" y="3" width="24" height="34" fill="#fff7e8" />
    <rect x="17" y="6" width="14" height="10" fill="#f08dbb" />
    <rect x="20" y="9" width="2" height="2" fill="#2b2233" />
    <rect x="26" y="9" width="2" height="2" fill="#2b2233" />
    <rect x="22" y="13" width="4" height="1" fill="#2b2233" />
    <rect x="12" y="19" width="24" height="1" fill="#9aa0a6" />
    <rect x="20" y="16" width="8" height="5" fill="#f08dbb" />
    <rect x="16" y="21" width="16" height="9" fill="#56ccf2" />
    <rect x="17" y="30" width="4" height="6" fill="#9b6bd6" />
    <rect x="27" y="30" width="4" height="6" fill="#9b6bd6" />
  </>
);

const LM_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#0d0a18" />
    <rect x="4" y="4" width="40" height="32" fill="#2a2046" />
    <rect x="8" y="8" width="32" height="4" fill="#7a6a9a" />
    <rect x="8" y="8" width="4" height="24" fill="#7a6a9a" />
    <rect x="8" y="28" width="22" height="4" fill="#7a6a9a" />
    <rect x="26" y="16" width="4" height="16" fill="#7a6a9a" />
    <rect x="26" y="16" width="14" height="4" fill="#7a6a9a" />
    <rect x="10" y="9" width="12" height="12" fill="#f2c94c" opacity="0.18" />
    <rect x="14" y="9" width="3" height="3" fill="#fff3dc" />
    <rect x="35" y="17" width="3" height="3" fill="#f2c94c" />
    <rect x="11" y="29" width="3" height="3" fill="#e0524d" />
  </>
);

const LF_ART = (
  <>
    <rect x="0" y="0" width="48" height="40" fill="#2b2142" />
    <rect x="0" y="28" width="48" height="12" fill="#6b4428" />
    <rect x="0" y="27" width="48" height="2" fill="#8a5a34" />
    <rect x="20" y="24" width="8" height="3" fill="#b8b8c4" />
    <rect x="22" y="15" width="4" height="1" fill="#7fe0ff" />
    <rect x="21" y="16" width="6" height="3" fill="#7fe0ff" />
    <rect x="22" y="19" width="4" height="2" fill="#3fa8d8" />
    <rect x="23" y="21" width="2" height="1" fill="#3fa8d8" />
    <rect x="17" y="9" width="14" height="16" fill="#bfe9ff" opacity="0.25" />
    <rect x="17" y="9" width="1" height="16" fill="#9fd6ee" />
    <rect x="30" y="9" width="1" height="16" fill="#9fd6ee" />
    <rect x="19" y="11" width="1" height="8" fill="#ffffff" opacity="0.6" />
    <rect x="3" y="22" width="9" height="6" fill="#f5d0b0" />
    <rect x="36" y="22" width="9" height="6" fill="#d9a37a" />
  </>
);

const DAB_ART = (
  <>
    {Array.from({ length: 4 }, (_, r) =>
      Array.from({ length: 5 }, (_, c) => <rect key={`${r}-${c}`} x={6 + c * 8} y={5 + r * 8} width="3" height="3" fill="#fff7ea" />),
    )}
    <rect x="9" y="6" width="5" height="1" fill="#f0a3b5" />
    <rect x="9" y="14" width="5" height="1" fill="#f0a3b5" />
    <rect x="8" y="7" width="1" height="7" fill="#f0a3b5" />
    <rect x="14" y="7" width="1" height="7" fill="#f0a3b5" />
    <rect x="9" y="7" width="5" height="7" fill="#f0a3b5" opacity="0.35" />
    <rect x="25" y="14" width="5" height="1" fill="#f2c36b" />
    <rect x="25" y="22" width="5" height="1" fill="#f2c36b" />
    <rect x="24" y="15" width="1" height="7" fill="#f2c36b" />
    <rect x="30" y="15" width="1" height="7" fill="#f2c36b" />
    <rect x="25" y="15" width="5" height="7" fill="#f2c36b" opacity="0.35" />
    <rect x="33" y="30" width="5" height="1" fill="#fff7ea" />
  </>
);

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
