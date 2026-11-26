"use client";

import { Heart, Gamepad2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { asGameKey, gamePath, GAME_NAMES } from "@/components/arcade/arcade-provider";
import {
  fromRow,
  isOpen,
  REQUEST_COLUMNS,
  requestErrorText,
  upsertRequest,
  type AppRequest,
  type RequestKind,
  type RequestRow,
} from "@/features/requests/types";

interface RequestsApi {
  /** Open requests from your person, waiting for you. */
  incoming: AppRequest[];
  /** Open requests you sent. */
  outgoing: AppRequest[];
  /** Resolves to an error message to show, or null on success. */
  send(kind: RequestKind, payload?: Record<string, unknown>): Promise<string | null>;
  respond(id: string, accept: boolean): Promise<string | null>;
  cancel(id: string): Promise<string | null>;
}

const RequestsContext = createContext<RequestsApi | null>(null);

export function useRequests(): RequestsApi {
  const ctx = useContext(RequestsContext);
  if (!ctx) throw new Error("useRequests must be used inside <RequestsProvider>");
  return ctx;
}

const POLL_MS = 5000;

export function RequestsProvider({
  roomId,
  meId,
  partnerName,
  children,
}: {
  roomId: string;
  meId: string;
  partnerName: string | null;
  children: ReactNode;
}) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [requests, setRequests] = useState<AppRequest[]>([]);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("requests")
      .select(REQUEST_COLUMNS)
      .eq("room_id", roomId)
      .gt("expires_at", new Date(Date.now() - 60_000).toISOString())
      .order("created_at", { ascending: true });
    if (data) setRequests((data as RequestRow[]).map(fromRow));
  }, [supabase, roomId]);

  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const channel = supabase
      .channel(`april-requests:${roomId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "requests", filter: `room_id=eq.${roomId}` }, (payload) => {
        if (payload.eventType === "DELETE") return;
        setRequests((cur) => upsertRequest(cur, fromRow(payload.new as RequestRow)));
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void load();
      });
    const poll = setInterval(() => void load(), POLL_MS);
    const tick = setInterval(() => setNow(Date.now()), 5000);
    const onVisible = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(poll);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [supabase, roomId, load]);

  const run = useCallback(
    async (call: PromiseLike<{ error: { message: string } | null }>) => {
      const { error } = await call;
      void load();
      return error ? requestErrorText(error.message) : null;
    },
    [load],
  );

  const api = useMemo<RequestsApi>(() => {
    const open = requests.filter((r) => isOpen(r, now));
    return {
      incoming: open.filter((r) => r.fromUser !== meId),
      outgoing: open.filter((r) => r.fromUser === meId),
      send: (kind, payload = {}) => run(supabase.rpc("request_send", { p_kind: kind, p_payload: payload })),
      respond: async (id, accept) => {
        const req = requests.find((r) => r.id === id);
        const isGame = req?.kind === "game_invite";
        setRequests((cur) => cur.map((r) => (r.id === id ? { ...r, status: accept ? "accepted" : "declined" } : r)));
        if (isGame && accept) {
          // Accepting a game invite starts the match, and takes you to the table.
          const { data, error } = await supabase.rpc("game_accept_invite", { p_request: id });
          void load();
          if (error) return requestErrorText(error.message);
          if (typeof data === "string") router.push(gamePath(data, asGameKey(req?.payload.game)));
          return null;
        }
        return run(supabase.rpc("request_respond", { p_id: id, p_accept: accept }));
      },
      cancel: (id) => run(supabase.rpc("request_cancel", { p_id: id })),
    };
  }, [requests, now, meId, supabase, run, load, router]);

  return (
    <RequestsContext.Provider value={api}>
      {children}
      <IncomingRequests partnerName={partnerName ?? "Your person"} />
    </RequestsContext.Provider>
  );
}

/** What your person is asking of you, shown wherever you are in the app. */
function IncomingRequests({ partnerName }: { partnerName: string }) {
  const { incoming, respond } = useRequests();
  if (incoming.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-4 top-16 z-40 flex flex-col items-end gap-2 md:inset-x-auto md:bottom-6 md:right-6 md:top-auto" aria-live="polite">
      {incoming.map((r) => (
        <div key={r.id} role="status" className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl border border-blossom bg-paper p-3.5 shadow-lift">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-petal text-rose-deep">
            {r.kind === "nudge" ? <Heart size={20} aria-hidden="true" /> : <Gamepad2 size={20} aria-hidden="true" />}
          </span>
          <div className="min-w-0 flex-1">
            {r.kind === "nudge" ? (
              <p className="font-bold leading-snug">{partnerName} is thinking of you</p>
            ) : (
              <p className="font-bold leading-snug">
                {partnerName} wants to play {GAME_NAMES[asGameKey(r.payload.game)]}
              </p>
            )}
          </div>
          {r.kind === "nudge" ? (
            <button type="button" onClick={() => void respond(r.id, true)} className="rounded-full bg-rose px-3.5 py-1.5 text-sm font-bold text-white">
              Aww
            </button>
          ) : (
            <div className="flex gap-1.5">
              <button type="button" onClick={() => void respond(r.id, true)} className="rounded-full bg-rose px-3.5 py-1.5 text-sm font-bold text-white">
                Play
              </button>
              <button type="button" onClick={() => void respond(r.id, false)} aria-label="Not now" className="rounded-full p-1.5 text-ink-soft hover:bg-petal">
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
