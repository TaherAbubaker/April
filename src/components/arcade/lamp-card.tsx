"use client";

import { Moon } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { timeAgo } from "@/features/arcade/format";
import type { LampOverview } from "@/features/lamplight/types";
import { createClient } from "@/lib/supabase/client";

/** The Lamplight poster in the Arcade's game list: a lamp over a little table of cards. */
export function LampCard({ meId, partnerName, canPlay }: { meId: string; partnerName: string; canPlay: boolean }) {
  const supabase = useMemo(() => createClient(), []);
  const [o, setO] = useState<LampOverview | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => void supabase.rpc("lamp_overview").then(({ data }) => alive && data && setO(data as LampOverview));
    const first = setTimeout(load, 0);
    const poll = setInterval(load, 6000);
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(poll);
    };
  }, [supabase]);

  const partnerLit = o?.active && o.active.startedBy !== meId;
  const label = o?.active ? (partnerLit ? `Join ${partnerName}'s night` : "Back to your night") : "Light the lamp";

  return (
    <article className="flex h-full gap-4 rounded-xl border border-linen bg-paper/80 p-3.5 shadow-soft">
      <div className="grid w-28 shrink-0 place-items-center overflow-hidden rounded-lg bg-[#1c1530] sm:w-32" aria-hidden="true">
        <svg viewBox="0 0 48 40" className="h-full w-full" shapeRendering="crispEdges">
          <rect width="48" height="40" fill="#1c1530" />
          <ellipse cx="24" cy="14" rx="22" ry="14" fill="#f2c36b" opacity="0.16" />
          <polygon points="17,16 31,16 28,8 20,8" fill="#f2c36b" />
          <rect x="23" y="16" width="2" height="12" fill="#6b5a4a" />
          <rect x="20" y="28" width="8" height="2" fill="#4a3c33" />
          <rect x="6" y="32" width="36" height="3" fill="#3a2646" />
          <rect x="10" y="26" width="9" height="7" fill="#fff4e3" transform="rotate(-8 14 30)" />
          <rect x="29" y="27" width="9" height="6" fill="#e9a8b8" transform="rotate(8 34 30)" />
        </svg>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="font-display text-xl font-semibold">Lamplight</h3>
        <p className="text-sm text-ink-soft">Questions you answer in secret and reveal together. No points, no winner.</p>
        {o?.last ? (
          <p className="mt-1.5 font-pixel text-sm text-rose-deep">
            Last night: {o.last.cards} {o.last.cards === 1 ? "card" : "cards"} · {timeAgo(o.last.closedAt)}
            {o.kept ? ` · ${o.kept} in the jar` : ""}
          </p>
        ) : null}
        <div className="mt-auto pt-3">
          {canPlay ? (
            <Link href="/play/lamplight" className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-rose px-4 py-2 text-sm font-bold text-white hover:bg-rose-deep">
              <Moon size={15} aria-hidden="true" /> {label}
            </Link>
          ) : null}
        </div>
      </div>
    </article>
  );
}
