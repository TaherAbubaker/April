"use client";

import { useCallback, useEffect, useRef } from "react";
import type { createClient } from "@/lib/supabase/client";

/** Lines this device's clock up with the server's (a few quick round trips, keeping the fastest). */
export function useServerClock(supabase: ReturnType<typeof createClient>) {
  const offset = useRef(0);
  useEffect(() => {
    let live = true;
    void (async () => {
      let best = Infinity;
      for (let i = 0; i < 4 && live; i++) {
        const t0 = Date.now();
        const { data } = await supabase.rpc("server_time_ms");
        const t1 = Date.now();
        const server = Number(data);
        if (data !== null && data !== undefined && Number.isFinite(server)) {
          const rtt = t1 - t0;
          if (rtt < best) {
            best = rtt;
            offset.current = server - (t0 + t1) / 2;
          }
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [supabase]);
  return useCallback(() => Date.now() + offset.current, []);
}
