"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** Messages from your person that you haven't read. Zero while you're in the chat itself. */
function useChatUnread(channelName: string): number {
  const pathname = usePathname();
  const inChat = pathname === "/chat" || pathname.startsWith("/chat/");
  const supabase = useMemo(() => createClient(), []);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const { data } = await supabase.rpc("chat_unread");
      if (!cancelled && typeof data === "number") setUnread(data);
    };
    void load();

    // RLS limits these events to messages in my own room.
    const channel = supabase
      .channel(channelName)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () => void load())
      .subscribe();
    const poll = setInterval(() => void load(), 15000);
    const onVisible = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [supabase, channelName, inChat]);

  return inChat ? 0 : unread;
}

export function ChatBadge() {
  const unread = useChatUnread("april-unread-side");
  if (unread <= 0) return null;
  return (
    <span
      className="ml-auto grid min-w-5 place-items-center rounded-full bg-rose px-1.5 text-xs font-bold leading-5 text-white"
      aria-label={`${unread} unread message${unread === 1 ? "" : "s"}`}
    >
      {unread > 9 ? "9+" : unread}
    </span>
  );
}

/** A small dot for the cramped bottom navigation. */
export function ChatDot() {
  const unread = useChatUnread("april-unread-bottom");
  if (unread <= 0) return null;
  return <span className="absolute right-3 top-1.5 size-2.5 rounded-full bg-rose ring-2 ring-paper" aria-label="Unread messages" />;
}
