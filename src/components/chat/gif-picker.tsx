"use client";

import { Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { GifResult } from "@/features/chat/gifs";
import { cn } from "@/lib/cn";

type Tab = "gifs" | "stickers";

/** Search GIFs or stickers (through our own /api/gifs, so the key never reaches the browser) and pick one to send. */
export function GifPicker({ onPick, onClose }: { onPick: (kind: "gif" | "sticker", g: GifResult) => void; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("gifs");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<GifResult[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");

  useEffect(() => {
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setState("loading");
      try {
        const res = await fetch(`/api/gifs?type=${tab}&q=${encodeURIComponent(q.trim())}`, { signal: ctrl.signal });
        if (res.status === 503) return setState("missing");
        if (!res.ok) return setState("error");
        const json = (await res.json()) as { results: GifResult[] };
        setItems(json.results);
        setState("ready");
      } catch {
        if (!ctrl.signal.aborted) setState("error");
      }
    }, q ? 350 : 0);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [tab, q]);

  return (
    <div className="border-t border-linen-deep bg-cream/80 p-3" role="dialog" aria-label="Pick a GIF or sticker">
      <div className="mb-2 flex items-center gap-2">
        {(["gifs", "stickers"] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} aria-pressed={tab === t} className={cn("rounded-full px-3 py-1 text-sm font-bold", tab === t ? "bg-rose text-white" : "bg-paper text-ink-soft hover:bg-petal")}>
            {t === "gifs" ? "GIFs" : "Stickers"}
          </button>
        ))}
        <label className="relative ml-1 min-w-0 flex-1">
          <span className="sr-only">Search</span>
          <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint" aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === "gifs" ? "Search GIFs" : "Search stickers"} className="w-full rounded-full border border-linen-deep bg-paper py-1.5 pl-8 pr-3 text-sm outline-none focus:border-blossom" />
        </label>
        <button type="button" onClick={onClose} aria-label="Close" className="grid size-8 place-items-center rounded-full hover:bg-petal"><X size={16} aria-hidden="true" /></button>
      </div>
      <div className="h-52 overflow-y-auto" aria-live="polite">
        {state === "missing" ? <p className="p-4 text-center text-sm text-ink-soft">GIFs aren&apos;t switched on yet. Add a GIPHY key to the app&apos;s settings.</p> : null}
        {state === "error" ? <p className="p-4 text-center text-sm text-ink-soft">Couldn&apos;t load those. Try again in a moment.</p> : null}
        {state === "loading" ? <p className="p-4 text-center text-sm text-ink-soft">Looking…</p> : null}
        {state === "ready" && items.length === 0 ? <p className="p-4 text-center text-sm text-ink-soft">Nothing found. Try another word.</p> : null}
        {state === "ready" ? (
          <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
            {items.map((g) => (
              <li key={g.id}>
                <button type="button" onClick={() => onPick(tab === "gifs" ? "gif" : "sticker", g)} className="block aspect-square w-full overflow-hidden rounded-lg bg-paper hover:ring-2 hover:ring-blossom focus-visible:ring-2 focus-visible:ring-blossom">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={g.preview} alt={g.title || "GIF"} loading="lazy" referrerPolicy="no-referrer" className="size-full object-contain" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="mt-2 text-center text-[0.65rem] text-ink-faint">Powered by GIPHY</p>
      </div>
    </div>
  );
}
