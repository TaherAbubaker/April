"use client";

import { Trophy } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { sfx } from "@/features/arcade/sfx";
import { createClient } from "@/lib/supabase/client";

interface Unlock { id: string; title: string; hint: string }

/** The little Steam-style pop-up when you two earn something. The same moment also lands in the chat as a card. */
export function AchievementToast({ roomId }: { roomId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [toast, setToast] = useState<Unlock | null>(null);
  const since = useRef(new Date().toISOString());
  const shown = useRef(new Set<string>());

  useEffect(() => {
    let live = true;
    let hide: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      const { data } = await supabase
        .from("messages")
        .select("id, meta, created_at")
        .eq("room_id", roomId)
        .eq("kind", "achievement")
        .gt("created_at", since.current)
        .order("created_at", { ascending: true })
        .limit(5);
      if (!live || !data) return;
      for (const row of data as { id: string; meta: { title?: string; hint?: string } | null; created_at: string }[]) {
        since.current = row.created_at;
        if (shown.current.has(row.id)) continue;
        shown.current.add(row.id);
        setToast({ id: row.id, title: row.meta?.title ?? "Achievement", hint: row.meta?.hint ?? "" });
        sfx.sparkle();
        clearTimeout(hide);
        hide = setTimeout(() => setToast(null), 6500);
      }
    };
    const channel = supabase
      .channel(`april-achievements:${roomId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `room_id=eq.${roomId}` }, () => void look())
      .subscribe();
    const poll = setInterval(() => void look(), 8000);
    return () => {
      live = false;
      clearTimeout(hide);
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [supabase, roomId]);

  if (!toast) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 lg:bottom-6 lg:justify-end lg:pr-6" role="status" aria-live="polite">
      <div key={toast.id} className="pointer-events-auto flex w-full max-w-xs animate-[toast-in_380ms_cubic-bezier(.2,1.3,.4,1)_both] items-center gap-3 rounded-xl border-2 border-[#3b2c30] bg-gradient-to-br from-[#fff1c4] to-[#f2c36b] px-3 py-2.5 text-[#3b2c30] shadow-lift">
        <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-[#3b2c30] text-[#f6d24a]"><Trophy size={24} aria-hidden="true" /></span>
        <span className="min-w-0">
          <span className="block text-[0.7rem] font-bold uppercase tracking-wider opacity-70">Achievement unlocked</span>
          <span className="block truncate font-display text-base font-bold leading-tight">{toast.title}</span>
          {toast.hint ? <span className="block text-xs leading-snug opacity-80">{toast.hint}</span> : null}
        </span>
      </div>
    </div>
  );
}
