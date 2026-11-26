"use client";

import { Play } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { timeAgo } from "@/features/arcade/format";
import type { MiniOverview } from "@/features/minigames/types";
import { createClient } from "@/lib/supabase/client";

function Poster({ href, title, blurb, line, label, art, bg }: {bg: string;  href: string; title: string; blurb: string; line: string | null; label: string; art: ReactNode }) {
  return (
    <article className="flex h-full gap-4 rounded-xl border border-linen bg-paper/80 p-3.5 shadow-soft">
      <div className={`grid w-28 shrink-0 place-items-center overflow-hidden rounded-lg sm:w-32 ${bg}`} aria-hidden="true">
        {art}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="font-display text-xl font-semibold">{title}</h3>
        <p className="text-sm text-ink-soft">{blurb}</p>
        {line ? <p className="mt-1.5 font-pixel text-sm text-rose-deep">{line}</p> : null}
        <div className="mt-auto pt-3">
          <Link href={href} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-rose px-4 py-2 text-sm font-bold text-white hover:bg-rose-deep">
            <Play size={15} aria-hidden="true" /> {label}
          </Link>
        </div>
      </div>
    </article>
  );
}

const MIM_ART = (
  <svg viewBox="0 0 48 40" className="h-full w-full" shapeRendering="crispEdges">
    <rect width="48" height="40" fill="#1f3a3f" />
    <rect x="4" y="12" width="14" height="10" fill="#fff4e3" />
    <rect x="30" y="18" width="14" height="10" fill="#e9a8b8" />
    <rect x="20" y="15" width="8" height="10" fill="#f2c36b" />
    <rect x="6" y="15" width="8" height="1" fill="#1f3a3f" />
    <rect x="32" y="21" width="8" height="1" fill="#fff4e3" />
    <rect x="22" y="18" width="4" height="1" fill="#1f3a3f" />
  </svg>
);

const ROR_ART = (
  <svg viewBox="0 0 48 40" className="h-full w-full" shapeRendering="crispEdges">
    <rect width="48" height="40" fill="#3a2243" />
    <rect x="6" y="8" width="16" height="22" fill="#fff4e3" />
    <rect x="26" y="8" width="16" height="22" fill="#e9a8b8" />
    <rect x="11" y="14" width="6" height="2" fill="#3a2243" />
    <rect x="9" y="19" width="10" height="2" fill="#3a2243" />
    <rect x="33" y="14" width="2" height="8" fill="#fff4e3" />
    <rect x="33" y="25" width="2" height="2" fill="#fff4e3" />
  </svg>
);

/** The two quiet games, as posters in the Arcade's game list. */
export function MiniCards({ meId, partnerName }: { meId: string; partnerName: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [o, setO] = useState<MiniOverview | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => void supabase.rpc("mini_overview").then(({ data }) => alive && data && setO(data as MiniOverview));
    const first = setTimeout(load, 0);
    const poll = setInterval(load, 6000);
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(poll);
    };
  }, [supabase]);

  const mimActive = o?.mim.active;
  const rorActive = o?.ror.active;
  return (
    <>
      <li>
        <Poster
          href="/play/middle"
          title="Meet in the Middle"
          blurb="Type a word in secret. Then find the one that sits between yours, until you both write the same."
          line={mimActive ? `Round ${mimActive.round} is waiting` : o?.mim.last ? (o.mim.last.status === "matched" ? `Last: met at “${o.mim.last.word}” · ${timeAgo(o.mim.last.at)}` : `Last: no match · ${timeAgo(o.mim.last.at)}`) : null}
          label={mimActive ? (mimActive.startedBy === meId ? "Back to your game" : `Join ${partnerName}`) : "Play"}
          art={MIM_ART}
          bg="bg-[#1f3a3f]"
        />
      </li>
      <li>
        <Poster
          href="/play/rumor"
          title="Real or Rumor"
          blurb="Tell a short story, true or made up. The other one decides which."
          line={rorActive ? "A game is going" : o?.ror.last ? `Last: ${o.ror.last.rounds} stories · ${timeAgo(o.ror.last.at)}` : null}
          label={rorActive ? (rorActive.startedBy === meId ? "Back to your game" : `Join ${partnerName}`) : "Play"}
          art={ROR_ART}
          bg="bg-[#3a2243]"
        />
      </li>
    </>
  );
}
