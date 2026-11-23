"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { devXpOverride } from "@/features/room/dev";
import type { RoomLife } from "@/features/room/types";

interface RoomLifeRow {
  lamp_on: boolean;
  fern_watered_at: string | null;
  fern_waterings: number;
  cat_accessory: string | null;
}

const fromRow = (row: RoomLifeRow, xp: number): RoomLife => ({
  xp,
  lampOn: row.lamp_on,
  fernWateredAt: row.fern_watered_at,
  fernWaterings: row.fern_waterings,
  catAccessory: row.cat_accessory,
});

const POLL_MS = 5000;

/** The room's shared lamp and fern: live over Realtime, polled as a fallback, changed only through RPCs. */
export function useRoomLife(roomId: string, initial: RoomLife) {
  const supabase = useMemo(() => createClient(), []);
  const [life, setLife] = useState<RoomLife>(() => ({ ...initial, xp: devXpOverride() ?? initial.xp }));
  const lifeRef = useRef<RoomLife>(initial);
  useEffect(() => {
    lifeRef.current = life;
  }, [life]);

  const refresh = useCallback(async () => {
    const [room, progress] = await Promise.all([
      supabase.from("shared_rooms").select("lamp_on, fern_watered_at, fern_waterings, cat_accessory").eq("id", roomId).single(),
      supabase.from("room_progression").select("xp").eq("room_id", roomId).single(),
    ]);
    if (room.data) setLife((cur) => fromRow(room.data as RoomLifeRow, devXpOverride() ?? progress.data?.xp ?? cur.xp));
  }, [supabase, roomId]);

  useEffect(() => {
    const channel = supabase
      .channel(`april-life:${roomId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "shared_rooms", filter: `id=eq.${roomId}` }, (payload) =>
        setLife((cur) => fromRow(payload.new as RoomLifeRow, cur.xp)),
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void refresh();
      });
    const poll = setInterval(() => void refresh(), POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [supabase, roomId, refresh]);

  /** Returns an error code, or null on success. */
  const setLamp = useCallback(
    async (on: boolean): Promise<string | null> => {
      setLife((cur) => ({ ...cur, lampOn: on })); // instant for you; the other device follows within a moment
      const { error } = await supabase.rpc("room_set_lamp", { p_on: on });
      if (error) {
        void refresh();
        return error.message;
      }
      return null;
    },
    [supabase, refresh],
  );

  const waterFern = useCallback(async (): Promise<string | null> => {
    const { error } = await supabase.rpc("room_water_fern");
    await refresh();
    return error ? error.message : null;
  }, [supabase, refresh]);

  const setCatAccessory = useCallback(
    async (key: string | null): Promise<string | null> => {
      setLife((cur) => ({ ...cur, catAccessory: key }));
      const { error } = await supabase.rpc("room_set_cat_accessory", { p_key: key ?? "" });
      if (error) {
        void refresh();
        return error.message;
      }
      return null;
    },
    [supabase, refresh],
  );

  return { life, lifeRef, setLamp, waterFern, setCatAccessory };
}
