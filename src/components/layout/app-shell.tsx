import Link from "next/link";
import type { ReactNode } from "react";
import { Settings } from "lucide-react";
import { signOutAction } from "@/features/auth/actions";
import type { AppContext } from "@/features/identity/server";
import {
  BottomNavLinks,
  SidebarLinks,
} from "@/components/navigation/nav-links";
import { MotionPreference } from "@/components/navigation/motion-preference";
import { AchievementToast } from "@/components/layout/achievement-toast";
import { ArcadeProvider } from "@/components/arcade/arcade-provider";
import { GameChat } from "@/components/arcade/game-chat";
import {
  ChromeOnly,
  MainFrame,
  ShellFrame,
} from "@/components/layout/shell-frame";
import { MusicProvider } from "@/components/music/music-provider";
import { RequestsProvider } from "@/components/requests/requests-provider";
import { Logo } from "@/components/ui/logo";

export function AppShell({
  context,
  reduceMotion,
  children,
}: {
  context: AppContext;
  reduceMotion: boolean;
  children: ReactNode;
}) {
  const { viewer, partner } = context;
  return (
    <ShellFrame>
      <MotionPreference reduced={reduceMotion} />

      {/* Desktop sidebar */}
      <ChromeOnly>
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-linen bg-paper/90 px-4 py-6 md:flex">
          <Link href="/home" className="mb-8 px-2" aria-label="April home">
            <Logo />
          </Link>
          <nav aria-label="Main">
            <SidebarLinks />
          </nav>
          <div className="mt-auto space-y-3">
            <div className="rounded-md bg-cream px-3.5 py-3 shadow-inset">
              <p className="text-xs font-bold uppercase tracking-wide text-ink-faint">
                In this room
              </p>
              <p className="mt-1 font-bold text-ink">{viewer.displayName}</p>
              <p className="text-sm text-ink-soft">
                {partner ? partner.displayName : "Waiting for your person"}
              </p>
            </div>
            <Link
              href="/settings"
              className="flex items-center gap-3 rounded-md px-3.5 py-2.5 font-bold text-ink-soft transition-colors hover:bg-linen/70 hover:text-ink"
            >
              <Settings size={20} aria-hidden="true" />
              Settings
            </Link>
          </div>
        </aside>

        {/* Mobile top bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-linen bg-cream/90 px-4 py-2.5 backdrop-blur md:hidden">
          <Link href="/home" aria-label="April home">
            <Logo size={24} />
          </Link>
          <Link
            href="/settings"
            aria-label="Settings"
            className="rounded-full p-2 text-ink-soft hover:bg-linen/70"
          >
            <Settings size={20} aria-hidden="true" />
          </Link>
        </header>
      </ChromeOnly>

      <RequestsProvider
        roomId={viewer.roomId}
        meId={viewer.id}
        partnerName={partner?.displayName ?? null}
      >
        <ArcadeProvider
          roomId={viewer.roomId}
          meId={viewer.id}
          partnerId={partner?.id ?? null}
        >
          <MusicProvider
            roomId={viewer.roomId}
            meId={viewer.id}
            partnerId={partner?.id ?? null}
          >
            <MainFrame>{children}</MainFrame>
            <AchievementToast roomId={viewer.roomId} />
            {partner ? <GameChat roomId={viewer.roomId} me={{ id: viewer.id, name: viewer.displayName }} partner={{ id: partner.id, name: partner.displayName }} /> : null}
          </MusicProvider>
        </ArcadeProvider>
      </RequestsProvider>

      {/* Mobile bottom nav */}
      <ChromeOnly>
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-linen bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        >
          <BottomNavLinks />
        </nav>
      </ChromeOnly>
    </ShellFrame>
  );
}

export function SignOutButton() {
  return (
    <form action={signOutAction}>
      <button
        type="submit"
        className="rounded-md bg-linen px-4 py-2.5 font-bold text-ink transition-colors hover:bg-linen-deep"
      >
        Sign out
      </button>
    </form>
  );
}

export function ShellSkeleton() {
  return (
    <div
      className="min-h-dvh md:pl-60"
      aria-busy="true"
      aria-label="Loading April"
    >
      <div className="fixed inset-y-0 left-0 hidden w-60 border-r border-linen bg-paper/90 md:block" />
      <div className="mx-auto max-w-6xl px-4 pt-10 md:px-8">
        <div className="h-9 w-48 animate-pulse rounded-md bg-linen/70" />
        <div className="mt-6 aspect-video w-full max-w-4xl animate-pulse rounded-xl bg-linen/60" />
      </div>
    </div>
  );
}
