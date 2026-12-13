"use client";

import { Send, Smile, Trophy } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GifPicker } from "@/components/chat/gif-picker";
import { LivingScene, type ScenePerson } from "@/components/chat/living-scene";
import { cn } from "@/lib/cn";
import { createClient } from "@/lib/supabase/client";
import type { GifResult } from "@/features/chat/gifs";
import { chatErrorText, fromRow, MAX_MESSAGE_LENGTH, mergeMessages, type ChatMessage, type MessageKind, type MessageRow } from "@/features/chat/types";

interface Props {
  roomId: string;
  me: { id: string; name: string };
  partner: { id: string; name: string } | null;
  initialMessages: ChatMessage[];
  initialPartnerReadAt: string | null;
  /** "panel" fills its parent (used for the chat inside a game). */
  variant?: "page" | "panel";
  /** When given (page variant), the little living picture of you two shows above the messages. */
  scene?: { me: ScenePerson; partner: ScenePerson | null; reduceMotion: boolean };
}

const POLL_MS = 4000;
const TYPING_TTL_MS = 3500;

function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function ChatView({ roomId, me, partner, initialMessages, initialPartnerReadAt, variant = "page", scene }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [partnerReadAt, setPartnerReadAt] = useState<string | null>(initialPartnerReadAt);
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [typing, setTyping] = useState(false);
  const [meTyping, setMeTyping] = useState(false);
  const meTypingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSent = useRef(0);
  const stickToBottom = useRef(true);

  const markRead = useCallback(() => {
    if (document.visibilityState === "visible") void supabase.rpc("chat_mark_read").then(() => undefined);
  }, [supabase]);

  /** Pull anything newer than what we have (used by polling and after reconnects). */
  const refresh = useCallback(async () => {
    const [msgs, members] = await Promise.all([
      supabase.from("messages").select("id, client_id, sender_id, body, created_at, kind, meta").eq("room_id", roomId).order("created_at", { ascending: false }).limit(50),
      partner ? supabase.from("room_members").select("chat_read_at").eq("user_id", partner.id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    if (msgs.data) setMessages((cur) => mergeMessages(cur, (msgs.data as MessageRow[]).map(fromRow)));
    if (members.data?.chat_read_at) setPartnerReadAt(members.data.chat_read_at);
  }, [supabase, roomId, partner]);

  useEffect(() => {
    markRead();
    const channel = supabase
      .channel(`april-chat:${roomId}`, { config: { broadcast: { self: false } } })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `room_id=eq.${roomId}` }, (payload) => {
        const incoming = fromRow(payload.new as MessageRow);
        setMessages((cur) => mergeMessages(cur, [incoming]));
        if (incoming.senderId !== me.id) {
          setTyping(false);
          markRead();
        }
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "room_members", filter: `room_id=eq.${roomId}` }, (payload) => {
        const row = payload.new as { user_id: string; chat_read_at: string };
        if (partner && row.user_id === partner.id) setPartnerReadAt(row.chat_read_at);
      })
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        if (!partner || payload?.userId !== partner.id) return;
        setTyping(true);
        if (typingTimer.current) clearTimeout(typingTimer.current);
        typingTimer.current = setTimeout(() => setTyping(false), TYPING_TTL_MS);
      })
      .subscribe((status) => {
        const isLive = status === "SUBSCRIBED";
        setLive(isLive);
        if (isLive) void refresh(); // catch anything missed while connecting
      });
    channelRef.current = channel;

    const poll = setInterval(() => void refresh(), POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void refresh();
        markRead();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);

    return () => {
      clearInterval(poll);
      if (typingTimer.current) clearTimeout(typingTimer.current);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
      void supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [supabase, roomId, me.id, partner, refresh, markRead]);

  // Keep the newest message in view, unless the reader scrolled up to look at history.
  useEffect(() => {
    const el = listRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, typing]);

  const send = useCallback(
    async (body: string, clientId: string, kind: MessageKind = "text", title = "") => {
      setMessages((cur) =>
        mergeMessages(
          cur.filter((m) => m.clientId !== clientId),
          [],
        ).concat([{ id: `pending-${clientId}`, clientId, senderId: me.id, body, createdAt: new Date().toISOString(), kind, meta: title ? { title } : null, state: "sending" }]),
      );
      const { error } =
        kind === "text"
          ? await supabase.rpc("chat_send", { p_body: body, p_client_id: clientId })
          : await supabase.rpc("chat_send_media", { p_kind: kind, p_url: body, p_title: title, p_client_id: clientId });
      if (error) {
        setNotice(chatErrorText(error.message));
        setMessages((cur) => cur.map((m) => (m.clientId === clientId ? { ...m, state: "failed" } : m)));
      } else {
        setNotice(null);
        void refresh();
      }
    },
    [supabase, me.id, refresh],
  );

  const [picking, setPicking] = useState(false);
  function sendMedia(kind: "gif" | "sticker", g: GifResult) {
    setPicking(false);
    stickToBottom.current = true;
    void send(g.url, crypto.randomUUID(), kind, g.title);
  }

  function submit() {
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    setMeTyping(false);
    stickToBottom.current = true;
    void send(body, crypto.randomUUID());
  }

  function onType(value: string) {
    setDraft(value);
    if (meTypingTimer.current) clearTimeout(meTypingTimer.current);
    setMeTyping(value.length > 0);
    if (value) meTypingTimer.current = setTimeout(() => setMeTyping(false), 2500);
    const now = Date.now();
    if (value && now - lastTypingSent.current > 2000 && live) {
      lastTypingSent.current = now;
      void channelRef.current?.send({ type: "broadcast", event: "typing", payload: { userId: me.id } });
    }
  }

  const tail = messages[messages.length - 1];
  const lastMessage = useMemo(() => (tail ? { senderId: tail.senderId, at: Date.parse(tail.createdAt) } : null), [tail]);
  const lastMine = [...messages].reverse().find((m) => m.senderId === me.id && !m.state);
  const seen = !!(lastMine && partnerReadAt && partnerReadAt >= lastMine.createdAt);

  const showScene = variant === "page" && scene;
  const box = (
    <div className={variant === "panel" ? "flex h-full min-h-0 flex-col overflow-hidden bg-paper" : cn("flex min-h-[18rem] max-w-3xl flex-col overflow-hidden rounded-xl border border-linen-deep bg-paper shadow-soft", showScene ? "h-[calc(100dvh-26rem)] sm:h-[calc(100dvh-30rem)] lg:h-[calc(100dvh-12rem)] lg:max-w-none lg:flex-1 lg:min-w-0" : "h-[calc(100dvh-15rem)]")}>
      <div
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="flex-1 space-y-1.5 overflow-y-auto px-4 py-4"
        role="log"
        aria-live="polite"
        aria-label="Messages"
      >
        {messages.length === 0 ? (
          <p className="grid h-full place-items-center text-center text-ink-soft">
            {partner ? `Say hi to ${partner.name}.` : "Messages will appear here."}
          </p>
        ) : null}
        {messages.map((m, i) => {
          const mine = m.senderId === me.id;
          const prev = messages[i - 1];
          const newGroup = !prev || prev.senderId !== m.senderId || Date.parse(m.createdAt) - Date.parse(prev.createdAt) > 5 * 60_000;
          if (m.kind === "achievement") {
            return (
              <div key={m.clientId} className="my-3 flex justify-center">
                <div className="flex w-full max-w-xs items-center gap-3 rounded-xl border-2 border-[#3b2c30] bg-gradient-to-br from-[#fff1c4] to-[#f2c36b] px-3 py-2.5 text-[#3b2c30] shadow-soft">
                  <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-[#3b2c30] text-[#f6d24a]"><Trophy size={24} aria-hidden="true" /></span>
                  <span className="min-w-0">
                    <span className="block text-[0.7rem] font-bold uppercase tracking-wider opacity-70">Achievement unlocked</span>
                    <span className="block truncate font-display text-base font-bold leading-tight">{m.meta?.title ?? m.body}</span>
                    {m.meta?.hint ? <span className="block text-xs leading-snug opacity-80">{m.meta.hint}</span> : null}
                    <span className="mt-0.5 block text-[0.7rem] opacity-60">{timeLabel(m.createdAt)}</span>
                  </span>
                </div>
              </div>
            );
          }
          return (
            <div key={m.clientId} className={cn("flex flex-col", mine ? "items-end" : "items-start", newGroup && i > 0 && "mt-3")}>
              <button
                type="button"
                disabled={m.state !== "failed"}
                onClick={() => void send(m.body, m.clientId, m.kind, m.meta?.title ?? "")}
                title={m.state === "failed" ? "Tap to retry" : undefined}
                className={cn(
                  "max-w-[82%] whitespace-pre-wrap break-words text-left leading-snug",
                  m.kind === "sticker" ? "p-0" : m.kind === "gif" ? "rounded-2xl p-1" : "rounded-2xl px-3.5 py-2",
                  m.kind === "sticker" ? "" : mine ? "rounded-br-md bg-rose text-white" : "rounded-bl-md bg-cream text-ink shadow-inset",
                  m.state === "sending" && "opacity-60",
                  m.state === "failed" && "ring-2 ring-danger",
                )}
              >
                {m.kind === "gif" || m.kind === "sticker" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.body} alt={m.meta?.title || (m.kind === "gif" ? "GIF" : "Sticker")} loading="lazy" referrerPolicy="no-referrer" className="max-h-52 max-w-full rounded-lg" />
                ) : (
                  m.body
                )}
              </button>
              {newGroup || m.state ? (
                <span className="mt-0.5 px-1 text-xs text-ink-faint">
                  {m.state === "failed" ? "Not sent. Tap to retry." : m.state === "sending" ? "Sending…" : timeLabel(m.createdAt)}
                </span>
              ) : null}
            </div>
          );
        })}
        {typing && partner ? <p className="px-1 text-sm italic text-ink-soft">{partner.name} is typing…</p> : null}
        {seen ? <p className="text-right text-xs font-bold text-ink-faint">Seen</p> : null}
      </div>

      {picking ? <GifPicker onPick={sendMedia} onClose={() => setPicking(false)} /> : null}
      <form
        className="flex items-end gap-2 border-t border-linen-deep bg-cream/60 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="sr-only" htmlFor="chat-draft">
          Message
        </label>
        <textarea
          id="chat-draft"
          value={draft}
          rows={1}
          maxLength={MAX_MESSAGE_LENGTH}
          onChange={(e) => onType(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={partner ? `Message ${partner.name}` : "Message"}
          className="max-h-32 min-h-[2.75rem] flex-1 resize-none rounded-lg border border-linen-deep bg-paper px-3.5 py-2.5 outline-none focus:border-blossom"
        />
        <button
          type="button"
          onClick={() => setPicking((v) => !v)}
          aria-label="GIFs and stickers"
          aria-expanded={picking}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-paper text-ink-soft shadow-soft hover:bg-petal"
        >
          <Smile size={20} aria-hidden="true" />
        </button>
        <button
          type="submit"
          disabled={!draft.trim()}
          aria-label="Send"
          className="grid size-11 shrink-0 place-items-center rounded-full bg-rose text-white shadow-soft transition-opacity disabled:opacity-40"
        >
          <Send size={18} aria-hidden="true" />
        </button>
      </form>
      <div className="flex items-center justify-between px-4 pb-2 text-xs text-ink-faint" aria-live="polite">
        <span>{notice ?? (live ? "Live" : "Connecting…")}</span>
        <span>Enter to send · Shift+Enter for a new line</span>
      </div>
    </div>
  );
  if (!showScene) return box;
  return (
    <div className="flex max-w-3xl flex-col gap-3 lg:max-w-none lg:flex-row-reverse lg:items-start">
      <div className="lg:w-[28rem] lg:shrink-0"><LivingScene me={scene.me} partner={scene.partner} meTyping={meTyping} partnerTyping={typing} lastMessage={lastMessage} reduceMotion={scene.reduceMotion} /></div>
      {box}
    </div>
  );
}
