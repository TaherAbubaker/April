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
}

const ArcadeContext = createContext<ArcadeApi | null>(null);

export function useArcade(): ArcadeApi {
  const ctx = useContext(ArcadeContext);
  if (!ctx) throw new Error("useArcade must be used inside <ArcadeProvider>");
  return ctx;
}

export const gamePath = (id: string) => `/play/uno/${id}`;
export const isGamePath = (path: string) => path.startsWith("/play/uno/") || path.startsWith("/play/lamplight") || path.startsWith("/play/middle") || path.startsWith("/play/rumor");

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
      const { data } = await supabase.from("game_matches").select("id").eq("room_id", roomId).eq("status", "active").order("created_at", { ascending: false });
      if (cancelled || !data) return;
      const ids = data.map((r) => r.id as string);
      if (seen.current === null) {
        seen.current = new Set(ids); // games that were already open: offered as "rejoin", never forced
      } else {
        const fresh = ids.find((id) => !seen.current!.has(id));
        for (const id of ids) seen.current.add(id);
        if (fresh && pathRef.current !== gamePath(fresh)) router.push(gamePath(fresh));
      }
      setActiveMatchId(ids[0] ?? null);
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

  const api = useMemo<ArcadeApi>(() => ({ partnerOnline: partnerWhere !== null, partnerWhere, activeMatchId }), [partnerWhere, activeMatchId]);
  return <ArcadeContext.Provider value={api}>{children}</ArcadeContext.Provider>;
}
