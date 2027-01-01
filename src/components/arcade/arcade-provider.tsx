"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";

export type Where = "home" | "play" | "chat" | "elsewhere";

interface ArcadeApi {
  /** Your person has April open right now. */
  partnerOnline: boolean;
  /** Which part of April they're in, when they're online. */
  partnerWhere: Where | null;
  /** A game is open in your room right now (you can rejoin it). */
  activeMatchId: string | null;
  /** Which game that open match is. */
  activeGame: GameKey | null;
}

const ArcadeContext = createContext<ArcadeApi | null>(null);

export function useArcade(): ArcadeApi {
  const ctx = useContext(ArcadeContext);
  if (!ctx) throw new Error("useArcade must be used inside <ArcadeProvider>");
  return ctx;
}

export type GameKey = "uno" | "xo" | "rps" | "c4" | "dab" | "sb" | "gp" | "dom" | "bb" | "lf" | "dt" | "ff" | "lm" | "sl" | "ld" | "bg" | "fs" | "sn" | "uc" | "rn" | "du" | "pl" | "ms" | "hl" | "os" | "lt" | "ib" | "mp" | "hu" | "dg" | "tt" | "sd" | "lr" | "od" | "kp" | "st" | "bw" | "cb" | "mm" | "em";
export const GAME_NAMES: Record<GameKey, string> = { uno: "UNO", xo: "XO", rps: "Rock Paper Scissors", c4: "4 in a Row", dab: "Dots and Boxes", sb: "Sea Battle", gp: "Guess the Person", dom: "Dominoes", bb: "Block Blast Battle", lf: "Light Fingers", dt: "Draw Together", ff: "Folded Friends", lm: "Lantern and Map", sl: "Snakes and Ladders", ld: "Ludo", bg: "Bingo", fs: "Forecast", sn: "Four Seasons", uc: "Under the Cushion", rn: "Runner", du: "Duet", pl: "Pool", ms: "Minefield", hl: "Harbor Lights", os: "The Other Side of the Story", lt: "Little Things", ib: "Ice Break", mp: "Mirror Pond", hu: "Hush", dg: "Dungeon Tales", tt: "Tents and Trees", sd: "Sudoku", lr: "The Long Road", od: "The Land of Oddments", kp: "Know Your Person", st: "Starlight", bw: "Bakery Wars", cb: "Cat Burglar", mm: "Moonlit Market", em: "Emoji Riddles" };
export const asGameKey = (g: unknown): GameKey => (g === "xo" || g === "rps" || g === "c4" || g === "dab" || g === "sb" || g === "gp" || g === "dom" || g === "bb" || g === "lf" || g === "dt" || g === "ff" || g === "lm" || g === "sl" || g === "ld" || g === "bg" || g === "fs" || g === "sn" || g === "uc" || g === "rn" || g === "du" || g === "pl" || g === "ms" || g === "hl" || g === "os" || g === "lt" || g === "ib" || g === "mp" || g === "hu" || g === "dg" || g === "tt" || g === "sd" || g === "lr" || g === "od" || g === "kp" || g === "st" || g === "bw" || g === "cb" || g === "mm" || g === "em" ? g : "uno");
export const gamePath = (id: string, game: GameKey = "uno") => `/play/${game}/${id}`;
export const isGamePath = (path: string) => path.startsWith("/play/uno/") || path.startsWith("/play/xo/") || path.startsWith("/play/rps/") || path.startsWith("/play/c4/") || path.startsWith("/play/dab/") || path.startsWith("/play/sb/") || path.startsWith("/play/gp/") || path.startsWith("/play/dom/") || path.startsWith("/play/bb/") || path.startsWith("/play/lf/") || path.startsWith("/play/dt/") || path.startsWith("/play/ff/") || path.startsWith("/play/lm/") || path.startsWith("/play/sl/") || path.startsWith("/play/ld/") || path.startsWith("/play/bg/") || path.startsWith("/play/fs/") || path.startsWith("/play/sn/") || path.startsWith("/play/uc/") || path.startsWith("/play/rn/") || path.startsWith("/play/du/") || path.startsWith("/play/pl/") || path.startsWith("/play/ms/") || path.startsWith("/play/lamplight") || path.startsWith("/play/middle") || path.startsWith("/play/rumor");

function whereFor(path: string): Where {
  if (path.startsWith("/home")) return "home";
  if (path.startsWith("/play")) return "play";
  if (path.startsWith("/chat")) return "chat";
  return "elsewhere";
}

const POLL_MS = 4000;

/**
 * Two things that need to work wherever you are in the app: knowing whether your person is around,
 * and taking you both to the game the moment one starts (like walking to the table together).
 */
export function ArcadeProvider({ roomId, meId, partnerId, children }: { roomId: string; meId: string; partnerId: string | null; children: ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  const [partnerWhere, setPartnerWhere] = useState<Where | null>(null);
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [activeGame, setActiveGame] = useState<GameKey | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const subscribed = useRef(false);
  const seen = useRef<Set<string> | null>(null); // matches that were already open when the app loaded

  useEffect(() => {
    pathRef.current = pathname;
    if (subscribed.current) void channelRef.current?.track({ where: whereFor(pathname) });
  }, [pathname]);

  // ---- presence: who is here, and where
  useEffect(() => {
    const channel = supabase.channel(`april-online:${roomId}`, { config: { presence: { key: meId } } });
    channelRef.current = channel;
    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState() as Record<string, Array<{ where?: Where }>>;
        const theirs = partnerId ? state[partnerId] : undefined;
        setPartnerWhere(theirs && theirs.length > 0 ? (theirs[theirs.length - 1].where ?? "elsewhere") : null);
      })
      .subscribe((status) => {
        subscribed.current = status === "SUBSCRIBED";
        if (subscribed.current) void channel.track({ where: whereFor(pathRef.current) });
      });
    return () => {
      subscribed.current = false;
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [supabase, roomId, meId, partnerId]);

  // ---- matches: a new game takes both of you to the table
  useEffect(() => {
    let cancelled = false;
    const look = async () => {
      const { data } = await supabase.from("game_matches").select("id, game").eq("room_id", roomId).eq("status", "active").order("created_at", { ascending: false });
      if (cancelled || !data) return;
      const ids = data.map((r) => r.id as string);
      const gameOf = new Map(data.map((r) => [r.id as string, asGameKey(r.game)]));
      if (seen.current === null) {
        seen.current = new Set(ids); // games that were already open: offered as "rejoin", never forced
      } else {
        const fresh = ids.find((id) => !seen.current!.has(id));
        for (const id of ids) seen.current.add(id);
        if (fresh && pathRef.current !== gamePath(fresh, gameOf.get(fresh))) router.push(gamePath(fresh, gameOf.get(fresh)));
      }
      setActiveMatchId(ids[0] ?? null);
      setActiveGame(ids[0] ? (gameOf.get(ids[0]) ?? "uno") : null);
    };
    void look();
    const channel = supabase
      .channel(`april-matches:${roomId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "game_matches", filter: `room_id=eq.${roomId}` }, () => void look())
      .subscribe();
    const poll = setInterval(() => void look(), POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [supabase, roomId, router]);

  const api = useMemo<ArcadeApi>(() => ({ partnerOnline: partnerWhere !== null, partnerWhere, activeMatchId, activeGame }), [partnerWhere, activeMatchId, activeGame]);
  return <ArcadeContext.Provider value={api}>{children}</ArcadeContext.Provider>;
}
