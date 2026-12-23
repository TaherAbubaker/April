/** A fast, short-lived line between the two players of a live game. Nothing is stored: it is just "here I am". */

import type { createClient } from "@/lib/supabase/client";

export interface LiveMsg {
  x: number;
  y: number;
  /** the sender's server-time in ms */
  at: number;
  /** An optional counter the sender bumps for an event (Hush: each call). */
  t?: number;
}

export interface Live {
  send(m: LiveMsg): void;
  /** "realtime" over the broadcast channel, "relay" through the database when Realtime is not reachable. */
  mode(): "connecting" | "realtime" | "relay";
  close(): void;
}

export function openLive(supabase: ReturnType<typeof createClient>, matchId: string, meId: string, onMsg: (m: LiveMsg) => void): Live {
  let mode: "connecting" | "realtime" | "relay" = "connecting";
  let closed = false;
  let relayTimer: number | null = null;
  let lastPut = 0;
  let latest: LiveMsg | null = null;

  const channel = supabase.channel(`april-live:${matchId}`, { config: { broadcast: { self: false } } });
  const startRelay = () => {
    if (closed || mode === "relay") return;
    mode = "relay";
    relayTimer = window.setInterval(() => {
      void supabase.rpc("mp_peek", { p_match: matchId }).then(({ data }) => {
        const row = (Array.isArray(data) ? data[0] : data) as { x?: number; y?: number; t?: number } | null | undefined;
        if (row && typeof row.x === "number" && typeof row.y === "number" && !closed) onMsg({ x: row.x, y: row.y, at: Date.now(), t: row.t });
      });
      if (latest) {
        const m = latest;
        latest = null;
        // the request only goes out once the builder is awaited, so ask for the result
        void supabase.rpc("mp_put", { p_match: matchId, p_x: m.x, p_y: m.y, p_t: m.t ?? 0 }).then(() => undefined);
      }
    }, 160);
  };
  const fallback = window.setTimeout(() => { if (mode === "connecting") startRelay(); }, 3500);

  channel
    .on("broadcast", { event: "p" }, ({ payload }) => {
      const p = payload as { u?: string; x?: number; y?: number; at?: number; t?: number };
      if (p?.u === meId || typeof p?.x !== "number" || typeof p?.y !== "number") return;
      onMsg({ x: p.x, y: p.y, at: p.at ?? Date.now(), t: p.t });
    })
    .subscribe((status) => {
      if (closed) return;
      if (status === "SUBSCRIBED") {
        window.clearTimeout(fallback);
        if (mode !== "relay") mode = "realtime";
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        startRelay();
      }
    });

  return {
    send(m) {
      if (closed) return;
      if (mode === "realtime") {
        void channel.send({ type: "broadcast", event: "p", payload: { u: meId, x: m.x, y: m.y, at: m.at, t: m.t } });
      } else if (mode === "relay") {
        const now = Date.now();
        if (now - lastPut >= 150) { lastPut = now; latest = m; } else latest = m;
      }
    },
    mode: () => mode,
    close() {
      closed = true;
      window.clearTimeout(fallback);
      if (relayTimer) window.clearInterval(relayTimer);
      void supabase.removeChannel(channel);
    },
  };
}
