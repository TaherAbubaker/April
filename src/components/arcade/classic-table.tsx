"use client";

import { KeepMemoryButton } from "@/components/memories/keep-button";
import { motion } from "framer-motion";
import { ArrowLeft, Flag, Hand, Mountain, Scissors } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BlastBody } from "@/components/arcade/blast-body";
import { DomBody } from "@/components/arcade/dom-body";
import { StatusLine, buzz, useBuzzWhen } from "@/components/arcade/game-feel";
import { ForecastBody } from "@/components/arcade/forecast-body";
import { SeasonsBody } from "@/components/arcade/seasons-body";
import { CushionBody } from "@/components/arcade/cushion-body";
import { BingoBody } from "@/components/arcade/bingo-body";
import { RunnerBody } from "@/components/arcade/runner-body";
import { DuetBody } from "@/components/arcade/duet-body";
import { StoryBody } from "@/components/arcade/story-body";
import { HushBody } from "@/components/arcade/hush-body";
import { DungeonBody } from "@/components/arcade/dungeon-body";
import { BakeryBody } from "@/components/arcade/bakery-body";
import { CatBody } from "@/components/arcade/cat-body";
import { MarketBody } from "@/components/arcade/market-body";
import { EmojiBody } from "@/components/arcade/emoji-body";
import { StarlightBody } from "@/components/arcade/starlight-body";
import { KnowBody } from "@/components/arcade/know-body";
import { OddmentsBody } from "@/components/arcade/oddments-body";
import { LongRoadBody } from "@/components/arcade/long-road-body";
import { PuzzleBody } from "@/components/arcade/puzzle-body";
import { MirrorBody } from "@/components/arcade/mirror-body";
import { IceBody } from "@/components/arcade/ice-body";
import { LittleBody } from "@/components/arcade/little-body";
import { HarborBody } from "@/components/arcade/harbor-body";
import { MineBody } from "@/components/arcade/mine-body";
import { PoolBody } from "@/components/arcade/pool-body";
import { LudoBody } from "@/components/arcade/ludo-body";
import { SnakesBody } from "@/components/arcade/snakes-body";
import { DrawBody } from "@/components/arcade/draw-body";
import { FoldBody } from "@/components/arcade/fold-body";
import { LanternBody } from "@/components/arcade/lantern-body";
import { LightsBody } from "@/components/arcade/lights-body";
import { GuessBody } from "@/components/arcade/guess-body";
import { SeaBody } from "@/components/arcade/sea-body";
import { useRequests } from "@/components/requests/requests-provider";
import { EMPTY_SCOREBOARD, MATCH_COLUMNS, type Scoreboard } from "@/features/arcade/uno";
import { classicErrorText, type C4State, type ClassicGame, type IbState, type MpState, type HuState, type DgState, type PzState, type LrState, type OdState, type KpState, type StState, type BwState, type CbState, type MmState, type EmState, type ClassicMatchRow, type BbState, type DabState, type DomState, type BgState, type FsState, type SnState, type UcState, type RnState, type DuState, type PlState, type MsState, type HlState, type OsState, type LtState, type DtState, type FfState, type LdState, type LmState, type SlState, type GpState, type LfState, type RpsState, type SbState } from "@/features/arcade/classics";
import type { Person } from "@/features/room/types";
import { createClient } from "@/lib/supabase/client";

interface Props<S> {
  game: ClassicGame;
  me: Person;
  partner: Person;
  initialMatch: ClassicMatchRow<S>;
  initialScoreboard: Scoreboard;
  reduceMotion: boolean;
}

const TITLES: Record<ClassicGame, string> = { fs: "Forecast", sn: "Four Seasons", uc: "Under the Cushion", rn: "Runner", du: "Duet", pl: "Pool", ms: "Minefield", hl: "Harbor Lights", os: "The Other Side of the Story", lt: "Little Things", ib: "Ice Break", mp: "Mirror Pond", hu: "Hush", dg: "Dungeon Tales", tt: "Tents and Trees", sd: "Sudoku", lr: "The Long Road", od: "The Land of Oddments", kp: "Know Your Person", st: "Starlight", bw: "Bakery Wars", cb: "Cat Burglar", mm: "Moonlit Market", em: "Emoji Riddles", sl: "Snakes and Ladders", ld: "Ludo", bg: "Bingo", dt: "Draw Together", ff: "Folded Friends", lm: "Lantern and Map", rps: "Rock Paper Scissors", c4: "4 in a Row", dab: "Dots and Boxes", sb: "Sea Battle", gp: "Guess the Person", dom: "Dominoes", bb: "Block Blast Battle", lf: "Light Fingers" };
const BACKDROP: Record<ClassicGame, string> = {
  fs: "radial-gradient(ellipse at 50% 40%, #2a4a6a 0%, #101c2e 78%)",
  sn: "radial-gradient(ellipse at 50% 40%, #3a5a3a 0%, #14221a 78%)",
  uc: "radial-gradient(ellipse at 50% 40%, #5a3a4a 0%, #231520 78%)",
  rn: "radial-gradient(ellipse at 50% 30%, #2d4a7a 0%, #101a30 80%)",
  du: "radial-gradient(ellipse at 50% 40%, #5a2f6a 0%, #1c1030 80%)",
  ms: "radial-gradient(ellipse at 50% 40%, #3a4a58 0%, #151c24 80%)",
  os: "radial-gradient(ellipse at 50% 30%, #4a3a6a 0%, #1c1630 80%)",
  lt: "radial-gradient(ellipse at 50% 30%, #6a4a5a 0%, #26161f 80%)",
  ib: "linear-gradient(180deg, #16314d 0%, #1c4a6e 55%, #0f2a45 100%)",
  mp: "radial-gradient(ellipse at 50% 20%, #1d4a5a 0%, #0a1b24 85%)",
  hu: "radial-gradient(ellipse at 50% 20%, #17372c 0%, #06110f 85%)",
  dg: "radial-gradient(ellipse at 50% 15%, #3a2a4a 0%, #120c1a 85%)",
  lr: "radial-gradient(ellipse at 50% 10%, #3b3a22 0%, #14150c 85%)",
  od: "radial-gradient(ellipse at 50% 10%, #5a2a5a 0%, #1a0f24 85%)",
  kp: "radial-gradient(ellipse at 50% 10%, #5a3a2a 0%, #1a100c 85%)",
  st: "radial-gradient(ellipse at 50% 0%, #1b2a5a 0%, #070b1e 85%)",
  bw: "radial-gradient(ellipse at 50% 0%, #6a4a2a 0%, #1f130a 85%)",
  cb: "radial-gradient(ellipse at 50% 0%, #2a2f4a 0%, #080a14 85%)",
  mm: "radial-gradient(ellipse at 50% 0%, #3a2f6a 0%, #0d0a1f 85%)",
  em: "radial-gradient(ellipse at 20% 0%, #5b2a6e 0%, #2a1740 45%, #120a22 100%)",
  tt: "radial-gradient(ellipse at 50% 20%, #2f5a3a 0%, #0f2016 85%)",
  sd: "radial-gradient(ellipse at 50% 20%, #3a4a6a 0%, #121a2c 85%)",
  hl: "radial-gradient(ellipse at 50% 30%, #2a3f66 0%, #0e1830 80%)",
  pl: "radial-gradient(ellipse at 50% 40%, #1f4a3a 0%, #0f1f1a 80%)",
  sl: "radial-gradient(ellipse at 50% 40%, #3a5a40 0%, #16241a 78%)",
  ld: "radial-gradient(ellipse at 50% 40%, #4a3a5a 0%, #1b1626 78%)",
  bg: "radial-gradient(ellipse at 50% 40%, #5a2f4a 0%, #231220 78%)",
  dt: "radial-gradient(ellipse at 50% 40%, #5a4a3a 0%, #241b20 75%)",
  ff: "radial-gradient(ellipse at 50% 40%, #3a4a66 0%, #1b2036 75%)",
  lm: "radial-gradient(ellipse at 50% 40%, #2a2442 0%, #0d0a18 80%)",
  rps: "radial-gradient(ellipse at 50% 45%, #4a3a66 0%, #241b36 70%)",
  c4: "radial-gradient(ellipse at 50% 45%, #2f4a80 0%, #1b1a33 70%)",
  dab: "radial-gradient(ellipse at 50% 45%, #5a3a58 0%, #241b36 70%)",
  sb: "radial-gradient(ellipse at 50% 40%, #24506e 0%, #121f33 75%)",
  gp: "radial-gradient(ellipse at 50% 40%, #4a3a66 0%, #241b36 75%)",
  dom: "radial-gradient(ellipse at 50% 40%, #234a42 0%, #14221f 75%)",
  bb: "radial-gradient(ellipse at 50% 40%, #3a2f66 0%, #1a1530 75%)",
  lf: "radial-gradient(ellipse at 50% 40%, #4a3a66 0%, #241b36 75%)",
};

/** Everything the three classics share: polling, the header, give up, the result card, rematch. */
export function ClassicTable<S extends { xp?: Record<string, { got: number; night: number; cap: number }> }>({ game, me, partner, initialMatch, initialScoreboard, reduceMotion }: Props<S>) {
  const supabase = useMemo(() => createClient(), []);
  const { send } = useRequests();
  const [match, setMatch] = useState(initialMatch);
  const [board, setBoard] = useState(initialScoreboard ?? EMPTY_SCOREBOARD);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmGiveUp, setConfirmGiveUp] = useState(false);
  const [rematchSent, setRematchSent] = useState(false);
  const seqRef = useRef(initialMatch.seq);

  const refresh = useCallback(async () => {
    const { data } = await supabase.from("game_matches").select(MATCH_COLUMNS).eq("id", initialMatch.id).maybeSingle();
    const m = data as unknown as ClassicMatchRow<S> | null;
    if (m && m.seq >= seqRef.current) {
      seqRef.current = m.seq;
      setMatch(m);
    }
  }, [supabase, initialMatch.id]);

  useEffect(() => {
    const channel = supabase
      .channel(`april-game:${initialMatch.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "game_matches", filter: `id=eq.${initialMatch.id}` }, () => void refresh())
      .subscribe();
    const poll = setInterval(() => void refresh(), game === "rn" || game === "du" ? 500 : game === "ms" ? 800 : game === "hl" ? 400 : game === "os" || game === "lt" ? 1000 : game === "ib" ? 700 : game === "mp" ? 1200 : game === "hu" ? 1000 : game === "dg" ? 1200 : game === "tt" || game === "sd" ? 900 : game === "lr" ? 1100 : game === "od" ? 1000 : game === "kp" ? 900 : game === "st" || game === "bw" || game === "cb" || game === "mm" || game === "em" ? 900 : game === "lf" ? 600 : game === "pl" ? 1000 : game === "bb" || game === "lm" || game === "bg" || game === "fs" ? 1000 : game === "dt" ? 1200 : 2000);
    return () => {
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [supabase, initialMatch.id, refresh, game]);

  const finished = match.status !== "active";
  useEffect(() => {
    if (!finished) return;
    void supabase.rpc("game_scoreboard").then(({ data }) => data && setBoard(data as Scoreboard));
  }, [finished, supabase]);

  /** Run one move (an RPC), show any refusal in words, then pull the new state. */
  const act = async (fn: string, args: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.rpc(fn, { p_match: match.id, ...args });
    if (e) setError(classicErrorText(e.message));
    await refresh();
    setBusy(false);
  };

  const giveUp = async () => {
    setConfirmGiveUp(false);
    const { error: e } = await supabase.rpc("game_resign", { p_match: match.id });
    if (e) setError(classicErrorText(e.message));
    await refresh();
  };

  const rematch = async () => {
    setRematchSent(true);
    const e = await send("game_invite", { game });
    if (e) {
      setRematchSent(false);
      setError(e);
    }
  };

  const st = match.state as unknown as S;
  const myTurn = match.status === "active" && match.turn === me.id;
  const iWon = match.winner === me.id;
  const draw = finished && match.winner === null && match.status === "finished";
  const abandoned = match.status === "abandoned";
  const myXp = st.xp?.[me.id];
  const myWins = board.wins[me.id] ?? 0;
  const theirWins = board.wins[partner.id] ?? 0;

  useBuzzWhen(myTurn, reduceMotion);
  const celebrated = useRef(false);
  useEffect(() => {
    if (match.status === "finished" && match.winner === me.id && !celebrated.current && !reduceMotion) buzz([20, 40, 30]);
    celebrated.current = match.status !== "active";
  }, [match.status, match.winner, me.id, reduceMotion]);

  let body: ReactNode;
  let status: string;
  if (game === "rps") {
    const s = st as unknown as RpsState;
    const iPicked = Boolean(s.locked?.[me.id]);
    const theyPicked = Boolean(s.locked?.[partner.id]);
    status = match.status === "active" ? (iPicked ? `Waiting for ${partner.displayName}…` : theyPicked ? `${partner.displayName} has picked. Your turn!` : "Pick one. They can't see it.") : null as unknown as string;
    body = <RpsBoard s={s} me={me} partner={partner} active={match.status === "active"} iPicked={iPicked} busy={busy} onPick={(p) => void act("rps_pick", { p_pick: p })} reduceMotion={reduceMotion} />;
  } else if (game === "c4") {
    const s = st as unknown as C4State;
    status = match.status === "active" ? (myTurn ? `Your turn — you're ${s.marks[me.id] === "r" ? "red" : "yellow"}` : `${partner.displayName} is thinking…`) : null as unknown as string;
    body = <C4Board s={s} me={me} canPlay={myTurn && !busy} onDrop={(c) => void act("c4_drop", { p_col: c })} reduceMotion={reduceMotion} />;
  } else if (game === "sb") {
    const s = st as unknown as SbState;
    status = match.status === "active" ? (s.phase === "place" ? (s.ready?.[me.id] ? `Waiting for ${partner.displayName}…` : "Hide your fleet") : myTurn ? "Your shot. Pick a square." : `${partner.displayName} is aiming…`) : null as unknown as string;
    body = <SeaBody match={match as unknown as ClassicMatchRow<SbState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "dom") {
    const s = st as unknown as DomState;
    status = match.status === "active" ? (myTurn ? "Your turn" : `${partner.displayName} is thinking…`) : null as unknown as string;
    body = <DomBody match={match as unknown as ClassicMatchRow<DomState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
    void s;
  } else if (game === "bb") {
    status = match.status === "active" ? "Fill lines. Clear them. Send blocks." : null as unknown as string;
    body = <BlastBody match={match as unknown as ClassicMatchRow<BbState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "lf") {
    status = match.status === "active" ? "First to three diamonds" : null as unknown as string;
    body = <LightsBody match={match as unknown as ClassicMatchRow<LfState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "sl") {
    status = match.status === "active" ? (myTurn ? "Your roll" : `${partner.displayName} is rolling…`) : null as unknown as string;
    body = <SnakesBody match={match as unknown as ClassicMatchRow<SlState>} me={me} partner={partner} busy={busy} act={act} refresh={refresh} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "ld") {
    const s = st as unknown as LdState;
    status = match.status === "active" ? (myTurn ? (s.phase === "roll" ? "Your roll" : "Pick a token") : `${partner.displayName} is playing…`) : null as unknown as string;
    body = <LudoBody match={match as unknown as ClassicMatchRow<LdState>} me={me} partner={partner} busy={busy} act={act} refresh={refresh} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "bg") {
    status = match.status === "active" ? "Watch your card. Shout when you have a line." : null as unknown as string;
    body = <BingoBody match={match as unknown as ClassicMatchRow<BgState>} me={me} partner={partner} busy={busy} act={act} refresh={refresh} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "fs") {
    const s = st as unknown as FsState;
    status = match.status === "active" ? `Case ${s.round} of ${s.rounds}` : null as unknown as string;
    body = <ForecastBody match={match as unknown as ClassicMatchRow<FsState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "sn") {
    const s = st as unknown as SnState;
    status = match.status === "active" ? (myTurn ? "Your turn" : `${partner.displayName} is gardening…`) : null as unknown as string;
    void s;
    body = <SeasonsBody match={match as unknown as ClassicMatchRow<SnState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "uc") {
    const s = st as unknown as UcState;
    status = match.status === "active" ? (s.phase === "hide" ? (s.hider === me.id ? "Hide your note" : `${partner.displayName} is hiding a note`) : s.phase === "seek" ? (s.hider === me.id ? "They are searching" : "Find the note") : "Round over") : null as unknown as string;
    body = <CushionBody match={match as unknown as ClassicMatchRow<UcState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "rn") {
    const s = st as unknown as RnState;
    status = match.status === "active" ? (s.phase === "ready" ? (s.ready?.[me.id] ? `Waiting for ${partner.displayName}…` : "Ready when you are") : s.phase === "run" ? "Run! Beat their score." : "Finishing up…") : null as unknown as string;
    body = <RunnerBody match={match as unknown as ClassicMatchRow<RnState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "du") {
    const s = st as unknown as DuState;
    status = match.status === "active" ? (s.phase === "ready" ? (s.ready?.[me.id] ? `Waiting for ${partner.displayName}…` : "Pick up your part") : "Play your part. Together!") : null as unknown as string;
    body = <DuetBody match={match as unknown as ClassicMatchRow<DuState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "ms") {
    const s = st as unknown as MsState;
    status = match.status === "active" ? (s.mode === "coop" ? `Clear it together. Lives: ${"♥".repeat(Math.max(0, s.lives ?? 0))}` : myTurn ? "Your click. Don't hit a mine." : `${partner.displayName} is picking a square…`) : null as unknown as string;
    body = <MineBody match={match as unknown as ClassicMatchRow<MsState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "hl") {
    const s = st as unknown as HlState;
    status = match.status === "active" ? (s.phase === "huddle" ? "Talk it over, then press ready" : `You are the ${s.watcher === me.id ? "Watcher" : "Pilot"} · Ship ${Math.min(s.ship + 1, s.ships)} of ${s.ships}`) : null as unknown as string;
    body = <HarborBody match={match as unknown as ClassicMatchRow<HlState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "tt" || game === "sd") {
    status = match.status === "active" ? "" : (null as unknown as string);
    body = <PuzzleBody match={match as unknown as ClassicMatchRow<PzState>} me={me} partner={partner} busy={busy} act={act} refresh={refresh} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "st") {
    status = match.status === "active" ? "" : (null as unknown as string);
    body = <StarlightBody match={match as unknown as ClassicMatchRow<StState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "em") {
    status = match.status === "active" ? "" : (null as unknown as string);
    body = <EmojiBody match={match as unknown as ClassicMatchRow<EmState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "mm") {
    status = match.status === "active" ? "" : (null as unknown as string);
    body = <MarketBody match={match as unknown as ClassicMatchRow<MmState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "cb") {
    status = match.status === "active" ? "" : (null as unknown as string);
    body = <CatBody match={match as unknown as ClassicMatchRow<CbState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "bw") {
    status = match.status === "active" ? "" : (null as unknown as string);
    body = <BakeryBody match={match as unknown as ClassicMatchRow<BwState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "kp") {
    status = match.status === "active" ? "" : (null as unknown as string);
    body = <KnowBody match={match as unknown as ClassicMatchRow<KpState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "od") {
    status = match.status === "active" ? "" : (null as unknown as string);
    body = <OddmentsBody match={match as unknown as ClassicMatchRow<OdState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "lr") {
    status = match.status === "active" ? "" : (null as unknown as string);
    body = <LongRoadBody match={match as unknown as ClassicMatchRow<LrState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "dg") {
    status = match.status === "active" ? "" : (null as unknown as string);
    body = <DungeonBody match={match as unknown as ClassicMatchRow<DgState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "hu") {
    status = match.status === "active" ? "" : (null as unknown as string);
    body = <HushBody match={match as unknown as ClassicMatchRow<HuState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "mp") {
    status = match.status === "active" ? "" : (null as unknown as string);
    body = <MirrorBody match={match as unknown as ClassicMatchRow<MpState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "ib") {
    const s = st as unknown as IbState;
    status = match.status === "active" ? (myTurn ? (s.shiver >= 2 ? "Your turn. The penguin is very nervous…" : "Your turn. Pick a block to hammer.") : `${partner.displayName} is picking a block…`) : null as unknown as string;
    body = <IceBody match={match as unknown as ClassicMatchRow<IbState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "lt") {
    const s = st as unknown as LtState;
    status = match.status === "active" ? (s.phase === "reveal" ? "Here is what you each chose" : s.picked?.[me.id] ? `Waiting for ${partner.displayName}…` : `Round ${s.round + 1} of ${s.rounds}`) : null as unknown as string;
    body = <LittleBody match={match as unknown as ClassicMatchRow<LtState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "os") {
    const s = st as unknown as OsState;
    status = match.status === "active" ? (s.locked[me.id] ? `Waiting for ${partner.displayName}…` : "Compare what you each saw") : null as unknown as string;
    body = <StoryBody match={match as unknown as ClassicMatchRow<OsState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "pl") {
    const s = st as unknown as PlState;
    status = match.status === "active" ? (myTurn ? (s.inhand ? "Ball in hand. Place the white ball." : "Your shot") : `${partner.displayName} is lining up…`) : null as unknown as string;
    body = <PoolBody match={match as unknown as ClassicMatchRow<PlState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "dt") {
    const s = st as unknown as DtState;
    status = match.status === "active" ? (s.phase === "result" ? "Round over" : s.drawer === me.id ? "Your turn to draw" : `${partner.displayName} is drawing. Guess!`) : null as unknown as string;
    body = <DrawBody match={match as unknown as ClassicMatchRow<DtState>} me={me} partner={partner} busy={busy} act={act} refresh={refresh} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "ff") {
    const s = st as unknown as FfState;
    status = match.status === "active" ? (s.phase === "top" ? (s.top === me.id ? "Draw a head" : `${partner.displayName} is drawing a head`) : s.phase === "bottom" ? (s.top === me.id ? `${partner.displayName} is drawing the body` : "Draw the body") : s.phase === "name" ? "Name your creature" : "Meet your creature") : null as unknown as string;
    body = <FoldBody match={match as unknown as ClassicMatchRow<FfState>} me={me} partner={partner} busy={busy} act={act} refresh={refresh} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "lm") {
    const s = st as unknown as LmState;
    status = match.status === "active" ? `Level ${s.level} of ${s.levels} · you are the ${s.walker === me.id ? "Walker" : "Navigator"}` : null as unknown as string;
    body = <LanternBody match={match as unknown as ClassicMatchRow<LmState>} me={me} partner={partner} busy={busy} act={act} refresh={refresh} supabase={supabase} reduceMotion={reduceMotion} />;
  } else if (game === "gp") {
    const s = st as unknown as GpState;
    status = match.status === "active" ? (s.phase === "pick" ? (s.picked?.[me.id] ? `Waiting for ${partner.displayName}…` : "Choose your person") : s.pending ? (myTurn ? `${partner.displayName} asked you something` : `${partner.displayName} is answering…`) : myTurn ? "Your turn" : `${partner.displayName} is thinking…`) : null as unknown as string;
    body = <GuessBody match={match as unknown as ClassicMatchRow<GpState>} me={me} partner={partner} busy={busy} act={act} supabase={supabase} reduceMotion={reduceMotion} />;
  } else {
    const s = st as unknown as DabState;
    status = match.status === "active" ? (myTurn ? `Your turn — you're ${s.marks[me.id] === "a" ? "rose" : "gold"}` : `${partner.displayName} is thinking…`) : null as unknown as string;
    body = <DabBoard s={s} me={me} partner={partner} canPlay={myTurn && !busy} onLine={(e) => void act("dab_line", { p_edge: e })} reduceMotion={reduceMotion} />;
  }
  const coop = game === "ff" || game === "lm" || game === "fs" || game === "uc" || game === "du" || game === "hl" || game === "os" || game === "lt" || game === "mp" || game === "hu" || game === "dg" || ((game === "tt" || game === "sd") && (st as unknown as PzState).mode === "split") || (game === "lr" && (st as unknown as LrState).mode === "coop") || (game === "od" && (st as unknown as OdState).mode === "coop") || game === "kp" || game === "st" || game === "cb" || (game === "ms" && (st as unknown as MsState).mode === "coop");
  if (match.status !== "active") status = abandoned ? "Game ended. No points either way." : coop ? ((st as unknown as { ok?: boolean }).ok ? "You did it together!" : "So close. Try again?") : draw ? "A draw!" : iWon ? "You win!" : `${partner.displayName} wins`;

  return (
    <div data-game-screen className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#241b36] text-cream" style={{ backgroundImage: BACKDROP[game] }}>
      <header className="flex items-center gap-2 px-3 py-2">
        <Link href="/play" aria-label="Leave to the Arcade" className="grid size-10 place-items-center rounded-full bg-white/10 hover:bg-white/20">
          <ArrowLeft className="size-5" />
        </Link>
        <div className="flex-1 text-center">
          <p className="font-display text-lg font-semibold leading-none">{TITLES[game]}</p>
          <p className="mt-0.5 text-xs text-cream/70">
            {me.displayName} {myWins} – {theirWins} {partner.displayName}
          </p>
        </div>
        {match.status === "active" ? (
          <button type="button" onClick={() => setConfirmGiveUp(true)} aria-label="Give up" className="grid size-10 place-items-center rounded-full bg-white/10 hover:bg-white/20">
            <Flag className="size-5" />
          </button>
        ) : (
          <span className="size-10" />
        )}
      </header>

      <main className="flex flex-1 flex-col items-center overflow-y-auto px-4 pb-6">
        <div className="my-auto flex w-full flex-col items-center gap-4">
        <StatusLine text={status} myTurn={myTurn} celebrate={finished && iWon} reduce={reduceMotion} />
        {error ? (
          <p role="alert" className="rounded-full bg-rose-deep/80 px-4 py-1 text-sm font-bold">
            {error}
          </p>
        ) : null}

        {body}

        {finished ? (
          <motion.div
            data-noshot
            className="flex flex-col items-center gap-3 text-center"
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 22, delay: 0.25 }}
          >
            {myXp && !abandoned ? <p className="text-sm font-bold text-sun">{myXp.got > 0 ? `+${myXp.got} XP for your Home (${myXp.night}/${myXp.cap} tonight)` : "You are full of XP for tonight. Back tomorrow!"}</p> : null}
            {abandoned || coop ? null : !draw ? <p className="text-sm text-cream/75">+1 point for {iWon ? "you" : partner.displayName}</p> : <p className="text-sm text-cream/75">No point for a draw.</p>}
            {match.status === "finished" ? <KeepMemoryButton matchId={match.id} /> : null}
            <div className="flex gap-2">
              <button type="button" disabled={rematchSent} onClick={() => void rematch()} className="rounded-full bg-rose px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-deep disabled:opacity-60">
                {rematchSent ? `Waiting for ${partner.displayName}…` : "Play again"}
              </button>
              <Link href="/play" className="rounded-full bg-white/10 px-5 py-2.5 text-sm font-bold hover:bg-white/20">
                Back to the Arcade
              </Link>
            </div>
          </motion.div>
        ) : null}
        </div>
      </main>

      {confirmGiveUp ? (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/60 px-6" role="dialog" aria-modal="true" aria-label="Give up?">
          <div className="w-full max-w-xs rounded-2xl bg-[#2b2142] p-5 text-center ring-1 ring-white/15">
            <p className="font-display text-xl font-semibold">End this game?</p>
            <p className="mt-1 text-sm text-cream/75">Nobody loses and nobody gets a point.</p>
            <div className="mt-4 flex justify-center gap-2">
              <button type="button" onClick={() => setConfirmGiveUp(false)} className="rounded-full bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/20">
                Keep playing
              </button>
              <button type="button" onClick={() => void giveUp()} className="rounded-full bg-rose px-4 py-2 text-sm font-bold text-white hover:bg-rose-deep">
                End game
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ---------- Rock Paper Scissors ---------- */

const PICKS = [
  { key: "r" as const, label: "Rock", Icon: Mountain },
  { key: "p" as const, label: "Paper", Icon: Hand },
  { key: "s" as const, label: "Scissors", Icon: Scissors },
];

function PickIcon({ pick, className }: { pick: "r" | "p" | "s"; className?: string }) {
  const Icon = PICKS.find((p) => p.key === pick)?.Icon ?? Mountain;
  return <Icon className={className} aria-hidden="true" />;
}

function RpsBoard({ s, me, partner, active, iPicked, busy, onPick, reduceMotion }: { s: RpsState; me: Person; partner: Person; active: boolean; iPicked: boolean; busy: boolean; onPick(p: "r" | "p" | "s"): void; reduceMotion: boolean }) {
  const last = s.rounds[s.rounds.length - 1];
  return (
    <div className="flex w-full max-w-md flex-col items-center gap-5">
      <div className="flex items-center gap-6 text-center">
        {[me, partner].map((p) => (
          <div key={p.id}>
            <p className="text-sm font-bold text-cream/75">{p.displayName}</p>
            <p className="flex justify-center gap-1.5 pt-1" aria-label={`${s.score[p.id] ?? 0} of 2 rounds`}>
              {[0, 1].map((i) => (
                <span key={i} className={`size-4 rounded-sm ${i < (s.score[p.id] ?? 0) ? "bg-sun" : "bg-white/15"}`} />
              ))}
            </p>
          </div>
        ))}
      </div>

      {last ? (
        <motion.div key={s.rounds.length} initial={reduceMotion ? false : { scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex w-full items-center justify-center gap-4 rounded-2xl bg-[#2b2142] px-4 py-4 ring-1 ring-white/10" aria-label="Last round">
          <div className="grid place-items-center gap-1">
            <PickIcon pick={last.picks[me.id]} className="size-12 text-rose" />
            <span className="text-xs text-cream/70">You</span>
          </div>
          <span className="text-sm font-bold text-cream/60">{last.winner === null ? "draw — go again" : last.winner === me.id ? "you took it" : `${partner.displayName} took it`}</span>
          <div className="grid place-items-center gap-1">
            <PickIcon pick={last.picks[partner.id]} className="size-12 text-sun" />
            <span className="text-xs text-cream/70">{partner.displayName}</span>
          </div>
        </motion.div>
      ) : null}

      {active ? (
        <div className="grid w-full grid-cols-3 gap-3" role="group" aria-label="Your pick">
          {PICKS.map(({ key, label, Icon }) => (
            <button key={key} type="button" disabled={iPicked || busy} onClick={() => onPick(key)} className="grid place-items-center gap-1.5 rounded-2xl bg-[#3a2c55] py-5 font-bold ring-1 ring-white/10 transition hover:bg-[#4a3870] disabled:cursor-default disabled:opacity-50">
              <Icon className="size-9" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* ---------- 4 in a Row ---------- */

const DISC = { r: "#e0645a", y: "#f2d05b" } as const;

function C4Board({ s, me, canPlay, onDrop, reduceMotion }: { s: C4State; me: Person; canPlay: boolean; onDrop(c: number): void; reduceMotion: boolean }) {
  const win = new Set(s.lines ?? []);
  const mine = s.marks[me.id];
  return (
    <div className="grid w-full max-w-[min(26rem,60vh*1.1666)] shrink-0 grid-cols-7 gap-1.5 rounded-2xl bg-[#3d63a8] p-2 ring-2 ring-[#2b4a82]" role="grid" aria-label="4 in a Row board">
      {Array.from({ length: 42 }, (_, i) => {
        const col = i % 7;
        const c = s.board[i] as "." | "r" | "y";
        const full = s.board[col] !== ".";
        return (
          <button
            key={i}
            type="button"
            role="gridcell"
            disabled={!canPlay || full}
            onClick={() => onDrop(col)}
            aria-label={`Column ${col + 1}, row ${Math.floor(i / 7) + 1}${c === "." ? ", empty" : c === "r" ? ", red" : ", yellow"}`}
            className={`group relative grid aspect-square place-items-center rounded-full bg-[#1b1a33] ${canPlay && !full ? "cursor-pointer" : "cursor-default"}`}
          >
            {c !== "." ? (
              <motion.span
                initial={reduceMotion ? false : { y: -120, opacity: 0.4 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 22 }}
                className={`size-[86%] rounded-full ${win.has(i) ? "ring-4 ring-white shadow-[0_0_10px_rgba(255,255,255,0.8)]" : ""}`}
                style={{ background: DISC[c] }}
              />
            ) : canPlay && !full && mine ? (
              <span className="size-[86%] rounded-full opacity-0 transition-opacity group-hover:opacity-30" style={{ background: DISC[mine] }} />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Dots and Boxes ---------- */

const MARK_COLOR = { a: "#f0a3b5", b: "#f2c36b" } as const;
const CELL = 56;
const PAD = 20;

function DabBoard({ s, me, partner, canPlay, onLine, reduceMotion }: { s: DabState; me: Person; partner: Person; canPlay: boolean; onLine(e: number): void; reduceMotion: boolean }) {
  const n = s.n ?? 4;
  const h = n * (n + 1);
  const size = PAD * 2 + CELL * n;
  const lastEdge = s.last?.edge;
  const edgeRect = (i: number) => {
    if (i < h) {
      const r = Math.floor(i / n);
      const c = i % n;
      return { x: PAD + c * CELL + 7, y: PAD + r * CELL - 4, w: CELL - 14, h: 8 };
    }
    const j = i - h;
    const r = Math.floor(j / (n + 1));
    const c = j % (n + 1);
    return { x: PAD + c * CELL - 4, y: PAD + r * CELL + 7, w: 8, h: CELL - 14 };
  };
  return (
    <div className="flex w-full max-w-[min(42rem,76vh)] shrink-0 flex-col items-center gap-3">
      <div className="flex gap-6 text-sm font-bold">
        {[me, partner].map((p) => (
          <span key={p.id} className="flex items-center gap-1.5">
            <span className="size-3 rounded-sm" style={{ background: MARK_COLOR[s.marks[p.id]] }} />
            {p.displayName} {s.score[p.id] ?? 0}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full rounded-3xl bg-[#3a2c55] ring-1 ring-white/10" role="group" aria-label="Dots and Boxes board">
        {Array.from({ length: n * n }, (_, i) => {
          const o = s.boxes[i];
          if (o === ".") return null;
          const mark = o as "a" | "b";
          return <motion.rect key={i} initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 0.45 }} x={PAD + (i % n) * CELL + 8} y={PAD + Math.floor(i / n) * CELL + 8} width={CELL - 16} height={CELL - 16} fill={MARK_COLOR[mark]} />;
        })}
        {Array.from({ length: 2 * h }, (_, i) => {
          const owner = s.edges[i];
          const taken = owner !== ".";
          const { x, y, w, h: hh } = edgeRect(i);
          const open = canPlay && !taken;
          return (
            <g key={i}>
              <rect x={x} y={y} width={w} height={hh} rx="3" fill={taken ? (MARK_COLOR[owner as "a" | "b"] ?? "#fff7ea") : "#ffffff"} opacity={taken ? (lastEdge === i ? 1 : 0.85) : 0.1} />
              {open ? (
                <rect role="button" tabIndex={0} aria-label={`Draw line ${i + 1}`} x={x - 7} y={y - 7} width={w + 14} height={hh + 14} fill="transparent" className="cursor-pointer hover:fill-white/25" onClick={() => onLine(i)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onLine(i)} />
              ) : null}
            </g>
          );
        })}
        {Array.from({ length: (n + 1) * (n + 1) }, (_, i) => (
          <rect key={i} x={PAD + (i % (n + 1)) * CELL - 4} y={PAD + Math.floor(i / (n + 1)) * CELL - 4} width="8" height="8" fill="#fff7ea" />
        ))}
      </svg>
    </div>
  );
}
