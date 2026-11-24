"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { isGamePath } from "@/components/arcade/arcade-provider";

/** While you're at a game table the app's menus step aside, so the game gets the whole screen. */
export function ShellFrame({ children }: { children: ReactNode }) {
  const game = isGamePath(usePathname());
  return <div className={game ? "min-h-dvh" : "min-h-dvh md:pl-60"}>{children}</div>;
}

export function ChromeOnly({ children }: { children: ReactNode }) {
  return isGamePath(usePathname()) ? null : <>{children}</>;
}

export function MainFrame({ children }: { children: ReactNode }) {
  const game = isGamePath(usePathname());
  return <main className={game ? "w-full" : "mx-auto w-full max-w-6xl px-4 pb-28 pt-6 md:px-8 md:pb-12 md:pt-10"}>{children}</main>;
}
