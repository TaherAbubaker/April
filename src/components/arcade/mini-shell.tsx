"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/** The full-screen frame the quiet two-person games share: a back link, a title, a dusk backdrop. */
export function MiniShell({ title, tint, children, actions }: { title: string; tint: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#1c1530] text-cream">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ backgroundImage: `radial-gradient(ellipse at 50% 20%, ${tint} 0%, transparent 65%)` }} />
      <header className="relative z-10 flex items-center gap-2 px-3 pt-3 sm:px-5">
        <Link href="/play" className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-sm font-bold hover:bg-white/20">
          <ArrowLeft size={15} aria-hidden="true" /> <span className="hidden sm:inline">Arcade</span>
          <span className="sr-only sm:hidden">Back to the Arcade</span>
        </Link>
        <p className="ml-1 hidden font-display text-lg font-semibold sm:block">{title}</p>
        <span className="flex-1" />
        {actions}
      </header>
      <main className="relative z-10 flex flex-1 flex-col items-center overflow-y-auto px-4 pb-10 pt-4">{children}</main>
    </div>
  );
}

export const pillButton = "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/10 px-3 py-2 text-sm font-bold hover:bg-white/20 disabled:opacity-60";
export const primaryButton = "rounded-full bg-rose px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-deep disabled:cursor-not-allowed disabled:opacity-50";
