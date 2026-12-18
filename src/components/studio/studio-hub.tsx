"use client";

import { Gift as GiftIcon, Image as ImageIcon, Mail, Palette, Sticker, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { PIXEL_SIZE, STICKER_SIZE, emptyPx, isBlank } from "@/features/studio/palette";
import { canEdit, friendlyStudioError, isArt, isPage, isPostcard, KIND_LABEL, type Creation, type Gift, type PageData } from "@/features/studio/types";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";
import { PageMaker } from "./page-maker";
import { PageView } from "./page-view";
import { PixelArt } from "./pixel-art";
import { PixelEditor } from "./pixel-editor";
import { FIELD, PostcardMaker, PostcardView } from "./postcard-maker";

type Tab = "mine" | "ours" | "gifts";
type View =
  | { t: "shelf" }
  | { t: "draw"; kind: "pixel" | "sticker"; id: string | null; title: string; px: string; shared: boolean }
  | { t: "postcard" }
  | { t: "page"; id: string | null; title: string; data: PageData };

interface Props {
  meId: string;
  partnerId: string | null;
  names: Record<string, string>;
  creations: Creation[];
  gifts: Gift[];
}

const BLANK_PAGE: PageData = { bg: "1", items: [], notes: [] };

function Preview({ c, className }: { c: Creation; className?: string }) {
  if (isArt(c.data)) return <PixelArt art={c.data} label={c.title} className={cn("aspect-square w-full rounded-md bg-paper", className)} />;
  if (isPostcard(c.data)) return <PostcardView card={c.data} className="scale-100" />;
  if (isPage(c.data)) return <PageView page={c.data} />;
  return null;
}

export function StudioHub({ meId, partnerId, names, creations, gifts }: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [tab, setTab] = useState<Tab>("mine");
  const [view, setView] = useState<View>({ t: "shelf" });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [kept, setKept] = useState<{ id: string; memory: string } | null>(null);
  const [giftFor, setGiftFor] = useState<string | null>(null);
  const [giftNote, setGiftNote] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const who = (id: string | null) => (id === meId ? "You" : (id && names[id]) || "Your person");
  const partnerName = partnerId ? names[partnerId] ?? "your person" : "your person";

  // The other person may hand over a turn or send a gift: look again every so often while the shelf is showing.
  useEffect(() => {
    if (view.t !== "shelf") return;
    const t = setInterval(() => router.refresh(), 15000);
    return () => clearInterval(t);
  }, [view.t, router]);

  const run = async (fn: string, args: Record<string, unknown>) => {
    setBusy(true);
    setNote(null);
    const { data, error } = await supabase.rpc(fn, args);
    setBusy(false);
    if (error) {
      setNote(friendlyStudioError(error.message));
      return { ok: false as const, data: null };
    }
    router.refresh();
    return { ok: true as const, data };
  };

  const giftByCreation = useMemo(() => new Map(gifts.map((g) => [g.creationId, g])), [gifts]);
  const mine = creations.filter((c) => c.owner === meId);
  const ours = creations.filter((c) => c.owner === null);
  const incoming = gifts.filter((g) => g.to === meId);
  const waiting = incoming.filter((g) => !g.openedAt);
  const received = incoming.filter((g) => g.openedAt).map((g) => ({ g, c: creations.find((c) => c.id === g.creationId) })).filter((x): x is { g: Gift; c: Creation } => !!x.c);
  const sent = gifts.filter((g) => g.from === meId);
  const yourTurn = ours.filter((c) => canEdit(c, meId)).length;
  const pictures = creations.filter((c) => (c.owner === meId || c.owner === null || giftByCreation.get(c.id)?.to === meId) && isArt(c.data));

  const startDraw = (kind: "pixel" | "sticker", shared: boolean) => {
    setNote(null);
    setView({ t: "draw", kind, id: null, title: "", px: emptyPx(kind === "pixel" ? PIXEL_SIZE : STICKER_SIZE), shared });
  };
  const edit = (c: Creation) => {
    setNote(null);
    if (isArt(c.data)) setView({ t: "draw", kind: c.kind as "pixel" | "sticker", id: c.id, title: c.title, px: c.data.px, shared: c.owner === null });
    else if (isPage(c.data)) setView({ t: "page", id: c.id, title: c.title, data: c.data });
  };

  const saveDraw = async (v: Extract<View, { t: "draw" }>, finish: boolean) => {
    const w = v.kind === "pixel" ? PIXEL_SIZE : STICKER_SIZE;
    const r = await run("creation_save", { p_id: v.id, p_kind: v.kind, p_title: v.title, p_data: { w, h: w, px: v.px }, p_shared: v.shared, p_finish: finish });
    if (r.ok) {
      setView({ t: "shelf" });
      setTab(v.shared ? "ours" : "mine");
    }
  };

  const keep = async (c: Creation) => {
    const r = await run("creation_keep", { p_id: c.id });
    if (r.ok && typeof r.data === "string") setKept({ id: c.id, memory: r.data });
  };

  // ------------------------------------------------------------------ editors
  if (view.t === "draw") {
    const v = view;
    const w = v.kind === "pixel" ? PIXEL_SIZE : STICKER_SIZE;
    return (
      <Card>
        <CardTitle>{v.kind === "pixel" ? (v.shared ? "Draw together" : "Pixel canvas") : "Sticker maker"}</CardTitle>
        <p className="mt-1 text-sm text-ink-soft">
          {v.shared
            ? `Add your bit, then pass it to ${partnerName}. Only the person whose turn it is can draw.`
            : v.kind === "sticker"
              ? "A tiny 16 x 16 picture with a see-through background, perfect for pages and postcards."
              : "A 32 x 32 canvas in April's colours."}
        </p>
        <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,30rem)_1fr]">
          <PixelEditor w={w} px={v.px} onChange={(px) => setView({ ...v, px })} maxBrush={v.kind === "sticker" ? 2 : 3} />
          <div className="space-y-3">
            <div>
              <label className="text-sm font-bold" htmlFor="draw-title">Name</label>
              <input id="draw-title" className={cn(FIELD, "mt-1")} maxLength={60} value={v.title} onChange={(e) => setView({ ...v, title: e.target.value })} placeholder={v.kind === "sticker" ? "Tiny heart" : "Sunset over the harbour"} />
            </div>
            {v.kind === "sticker" ? (
              <div className="flex items-center gap-3 rounded-lg bg-linen/60 p-3">
                <PixelArt art={{ w, h: w, px: v.px }} className="size-16 rounded bg-paper" />
                <p className="text-xs text-ink-soft">How it looks at its real size.</p>
              </div>
            ) : null}
            {note ? <p role="status" className="rounded-md bg-petal px-3 py-2 text-sm font-bold text-rose-deep">{note}</p> : null}
            <div className="flex flex-wrap gap-2">
              {v.shared ? (
                <>
                  <Button disabled={busy || !v.title.trim() || isBlank(v.px)} onClick={() => void saveDraw(v, false)}>Pass it to {partnerName}</Button>
                  {v.id ? <Button variant="soft" disabled={busy || !v.title.trim() || isBlank(v.px)} onClick={() => void saveDraw(v, true)}>It&apos;s finished</Button> : null}
                </>
              ) : (
                <>
                  <Button disabled={busy || !v.title.trim() || isBlank(v.px)} onClick={() => void saveDraw(v, true)}>Finish</Button>
                  <Button variant="soft" disabled={busy || !v.title.trim() || isBlank(v.px)} onClick={() => void saveDraw(v, false)}>Save for later</Button>
                </>
              )}
              <Button variant="ghost" onClick={() => setView({ t: "shelf" })}>Back</Button>
            </div>
          </div>
        </div>
      </Card>
    );
  }

  if (view.t === "postcard") {
    return (
      <Card>
        <CardTitle>Postcard</CardTitle>
        <p className="mb-4 mt-1 text-sm text-ink-soft">A picture, a few words and a stamp. Make it, then send it as a gift from the shelf.</p>
        <PostcardMaker
          pictures={pictures}
          busy={busy}
          note={note}
          onCancel={() => setView({ t: "shelf" })}
          onSave={async (title, data) => {
            const r = await run("creation_save", { p_id: null, p_kind: "postcard", p_title: title, p_data: data, p_shared: false, p_finish: true });
            if (r.ok) { setView({ t: "shelf" }); setTab("mine"); }
          }}
        />
      </Card>
    );
  }

  if (view.t === "page") {
    const v = view;
    return (
      <Card>
        <CardTitle>Scrapbook page</CardTitle>
        <div className="mt-3">
          <PageMaker
            key={v.id ?? "new"}
            pictures={pictures}
            initial={v.data}
            initialTitle={v.title}
            busy={busy}
            note={note}
            onCancel={() => setView({ t: "shelf" })}
            onSave={async (title, data, finish) => {
              const r = await run("creation_save", { p_id: v.id, p_kind: "page", p_title: title, p_data: data, p_shared: false, p_finish: finish });
              if (r.ok) { setView({ t: "shelf" }); setTab("mine"); }
            }}
          />
        </div>
      </Card>
    );
  }

  // ------------------------------------------------------------------ shelf
  const tiles = [
    { icon: Palette, label: "Pixel canvas", hint: "Draw on your own", onClick: () => startDraw("pixel", false) },
    { icon: Users, label: "Draw together", hint: partnerId ? `Pass it to ${partnerName} and back` : "Needs two of you", onClick: () => startDraw("pixel", true), disabled: !partnerId },
    { icon: Sticker, label: "Sticker maker", hint: "16 x 16, see-through", onClick: () => startDraw("sticker", false) },
    { icon: Mail, label: "Postcard", hint: "A picture and a message", onClick: () => { setNote(null); setView({ t: "postcard" }); } },
    { icon: ImageIcon, label: "Scrapbook page", hint: "Stickers and notes on paper", onClick: () => { setNote(null); setView({ t: "page", id: null, title: "", data: BLANK_PAGE }); } },
  ];

  const card = (c: Creation) => {
    const gift = giftByCreation.get(c.id);
    const isMine = c.owner === meId;
    return (
      <li key={c.id} className="flex flex-col gap-2 rounded-lg bg-paper p-3 shadow-soft ring-1 ring-linen">
        <Preview c={c} />
        <div>
          <p className="font-display text-lg font-semibold leading-tight">{c.title}</p>
          <p className="text-xs text-ink-faint">
            {KIND_LABEL[c.kind]} · {c.status === "draft" ? (c.owner === null ? (c.turn === meId ? "your turn" : `waiting for ${who(c.turn)}`) : "draft") : "finished"}
            {gift ? ` · ${gift.openedAt ? "gift opened" : "gift sent"}` : ""}
          </p>
        </div>
        <div className="mt-auto flex flex-wrap gap-1.5">
          {canEdit(c, meId) ? <Button className="px-3 py-1.5 text-sm" onClick={() => edit(c)}>{c.owner === null ? "Your turn" : "Keep going"}</Button> : null}
          {c.status === "finished" ? <Button variant="soft" className="px-3 py-1.5 text-sm" disabled={busy} onClick={() => void keep(c)}>Keep</Button> : null}
          {c.status === "finished" && isMine && !gift && partnerId ? <Button variant="soft" className="px-3 py-1.5 text-sm" onClick={() => { setGiftFor(giftFor === c.id ? null : c.id); setGiftNote(""); }}><GiftIcon size={14} aria-hidden="true" /> Gift</Button> : null}
          {isMine || c.owner === null ? (
            <Button variant="ghost" className="px-3 py-1.5 text-sm" disabled={busy} onClick={() => (confirmDelete === c.id ? (setConfirmDelete(null), void run("creation_delete", { p_id: c.id })) : setConfirmDelete(c.id))}>
              {confirmDelete === c.id ? "Really delete?" : "Delete"}
            </Button>
          ) : null}
        </div>
        {kept?.id === c.id ? (
          <p className="text-sm font-bold text-leaf-dark">
            Kept. <Link href={`/memories/${kept.memory}`} className="underline">See it in the scrapbook</Link>
          </p>
        ) : null}
        {giftFor === c.id ? (
          <div className="space-y-2 rounded-md bg-linen/60 p-2">
            <label className="text-xs font-bold" htmlFor={`gn-${c.id}`}>A note on the envelope (optional)</label>
            <input id={`gn-${c.id}`} className={FIELD} maxLength={140} value={giftNote} onChange={(e) => setGiftNote(e.target.value)} placeholder="Open me when you miss me" />
            <p className="text-xs text-ink-faint">{partnerName} sees the envelope first and opens it herself or himself when ready. Until then, it stays a surprise.</p>
            <Button className="px-3 py-1.5 text-sm" disabled={busy} onClick={async () => { const r = await run("creation_gift", { p_id: c.id, p_note: giftNote }); if (r.ok) setGiftFor(null); }}>Send it</Button>
          </div>
        ) : null}
      </li>
    );
  };

  const list = (items: Creation[], empty: string) =>
    items.length ? <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{items.map(card)}</ul> : <p className="rounded-lg bg-linen/60 p-4 text-sm text-ink-soft">{empty}</p>;

  return (
    <div className="space-y-6">
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {tiles.map(({ icon: Icon, label, hint, onClick, disabled }) => (
          <li key={label}>
            <button type="button" onClick={onClick} disabled={disabled} className="flex h-full w-full flex-col items-start gap-1 rounded-xl border border-linen-deep bg-paper p-4 text-left shadow-soft transition-transform hover:-translate-y-0.5 hover:border-blossom disabled:opacity-50">
              <span className="grid size-10 place-items-center rounded-full bg-petal text-rose-deep"><Icon size={20} aria-hidden="true" /></span>
              <span className="font-display text-lg font-semibold leading-tight">{label}</span>
              <span className="text-xs text-ink-soft">{hint}</span>
            </button>
          </li>
        ))}
      </ul>

      {note ? <p role="status" className="rounded-md bg-petal px-3 py-2 text-sm font-bold text-rose-deep">{note}</p> : null}

      <div>
        <div role="tablist" aria-label="Studio shelf" className="flex gap-2">
          {([["mine", "Mine", mine.length], ["ours", "Ours", yourTurn], ["gifts", "Gifts", waiting.length]] as const).map(([k, label, badge]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn("relative rounded-full border px-4 py-1.5 text-sm font-bold", tab === k ? "border-rose bg-petal text-rose-deep" : "border-linen-deep bg-paper text-ink-soft hover:bg-petal")}>
              {label}
              {k !== "mine" && badge > 0 ? <span className="ml-1.5 rounded-full bg-rose px-1.5 py-0.5 text-[0.65rem] text-white">{badge}</span> : null}
            </button>
          ))}
        </div>

        <div className="mt-4" role="tabpanel">
          {tab === "mine" ? list(mine, "Nothing here yet. Draw something, or make a sticker.") : null}
          {tab === "ours" ? list(ours, "No shared drawings yet. Start one with Draw together and pass it back and forth.") : null}
          {tab === "gifts" ? (
            <div className="space-y-6">
              {waiting.length ? (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {waiting.map((g) => (
                    <li key={g.id} className="rounded-lg border-2 border-dashed border-sun bg-sun/15 p-4">
                      <p className="flex items-center gap-2 font-display text-lg font-semibold"><Mail size={18} aria-hidden="true" /> A gift from {who(g.from)}</p>
                      {g.note ? <p className="mt-1 text-sm text-ink-soft">“{g.note}”</p> : null}
                      <Button className="mt-3" disabled={busy} onClick={() => void run("creation_gift_open", { p_gift: g.id })}>Open it</Button>
                    </li>
                  ))}
                </ul>
              ) : null}
              {received.length ? (
                <div>
                  <p className="mb-2 text-sm font-bold">Opened</p>
                  <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {received.map(({ g, c }) => (
                      <li key={g.id} className="flex flex-col gap-2 rounded-lg bg-paper p-3 shadow-soft ring-1 ring-linen">
                        <Preview c={c} />
                        <p className="font-display text-lg font-semibold leading-tight">{c.title}</p>
                        <p className="text-xs text-ink-faint">From {who(g.from)}{g.note ? ` · “${g.note}”` : ""}</p>
                        <Button variant="soft" className="mt-auto self-start px-3 py-1.5 text-sm" disabled={busy} onClick={() => void keep(c)}>Keep</Button>
                        {kept?.id === c.id ? <p className="text-sm font-bold text-leaf-dark">Kept. <Link href={`/memories/${kept.memory}`} className="underline">See it in the scrapbook</Link></p> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {sent.length ? (
                <div>
                  <p className="mb-2 text-sm font-bold">Sent by you</p>
                  <ul className="space-y-1 text-sm text-ink-soft">
                    {sent.map((g) => (
                      <li key={g.id}>{creations.find((c) => c.id === g.creationId)?.title ?? "A gift"}: {g.openedAt ? "opened" : "still sealed"}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {!waiting.length && !received.length && !sent.length ? <p className="rounded-lg bg-linen/60 p-4 text-sm text-ink-soft">No gifts yet. Finish something and press Gift on it.</p> : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
