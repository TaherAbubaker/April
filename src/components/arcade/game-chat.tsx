"use client";

import { MessageCircle, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { isGamePath } from "@/components/arcade/arcade-provider";
import { ChatView } from "@/components/chat/chat-view";
import { fromRow, type ChatMessage, type MessageRow } from "@/features/chat/types";
import { createClient } from "@/lib/supabase/client";
import { getQuiet, subscribeQuiet } from "@/features/arcade/quiet";

interface Props {
  roomId: string;
  me: { id: string; name: string };
  partner: { id: string; name: string };
}

/** The same chat as the Chat page, as a button and a sheet you can open in the middle of a game. */
export function GameChat({ roomId, me, partner }: Props) {
  const pathname = usePathname();
  const quiet = useSyncExternalStore(subscribeQuiet, getQuiet, () => false);
  const inGame = isGamePath(pathname);
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ messages: ChatMessage[]; readAt: string | null } | null>(null);
  const [unread, setUnread] = useState(false);
  const seenAt = useRef(new Date().toISOString());

  // A little dot when they write while the sheet is closed.
  useEffect(() => {
    if (!inGame || open) return;
    let live = true;
    const look = async () => {
      const { data: row } = await supabase.from("messages").select("created_at").eq("room_id", roomId).eq("sender_id", partner.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (live && row && (row.created_at as string) > seenAt.current) setUnread(true);
    };
    void look();
    const channel = supabase
      .channel(`april-gamechat:${roomId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `room_id=eq.${roomId}` }, () => void look())
      .subscribe();
    const poll = setInterval(() => void look(), 4000);
    return () => {
      live = false;
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [supabase, roomId, partner.id, inGame, open]);

  // Load the recent messages each time the sheet opens.
  useEffect(() => {
    if (!open) return;
    let live = true;
    void Promise.all([
      supabase.from("messages").select("id, client_id, sender_id, body, created_at, kind, meta").eq("room_id", roomId).order("created_at", { ascending: false }).limit(50),
      supabase.from("room_members").select("chat_read_at").eq("user_id", partner.id).maybeSingle(),
    ]).then(([msgs, member]) => {
      if (!live) return;
      setData({ messages: ((msgs.data ?? []) as MessageRow[]).map(fromRow).reverse(), readAt: (member.data?.chat_read_at as string | null) ?? null });
    });
    return () => {
      live = false;
    };
  }, [open, supabase, roomId, partner.id]);

  const toggle = () => {
    if (open) seenAt.current = new Date().toISOString();
    else setData(null);
    setUnread(false);
    setOpen((o) => !o);
  };

  if (!inGame || quiet) return null;
  return (
    <>
      <button type="button" onClick={toggle} aria-label={unread ? `Chat with ${partner.name} (new message)` : `Chat with ${partner.name}`} aria-expanded={open} className="fixed right-14 top-2 z-50 grid size-10 place-items-center rounded-full bg-white/10 text-cream backdrop-blur hover:bg-white/20">
        <MessageCircle className="size-5" aria-hidden="true" />
        {unread ? <span className="absolute right-1 top-1 size-3 rounded-full bg-rose ring-2 ring-[#241b36]" /> : null}
      </button>
      {open ? (
        <section aria-label={`Chat with ${partner.name}`} className="fixed inset-x-0 bottom-0 z-50 flex h-[68dvh] flex-col overflow-hidden rounded-t-2xl bg-paper shadow-lift ring-1 ring-black/20 md:inset-x-auto md:bottom-4 md:right-4 md:h-[34rem] md:w-96 md:rounded-2xl">
          <header className="flex items-center justify-between border-b border-linen-deep bg-cream px-4 py-2.5">
            <p className="font-display text-lg font-semibold text-ink">{partner.name}</p>
            <button type="button" onClick={toggle} aria-label="Close chat" className="grid size-9 place-items-center rounded-full text-ink-soft hover:bg-linen/70">
              <X className="size-5" aria-hidden="true" />
            </button>
          </header>
          <div className="min-h-0 flex-1">
            {data ? <ChatView variant="panel" roomId={roomId} me={me} partner={partner} initialMessages={data.messages} initialPartnerReadAt={data.readAt} /> : <p className="grid h-full place-items-center text-ink-soft">Loading…</p>}
          </div>
        </section>
      ) : null}
    </>
  );
}
