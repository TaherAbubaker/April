import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import Link from "next/link";
import { Gamepad2, MessageCircle, Palette } from "lucide-react";
import { ComingUpCard } from "@/components/calendar/coming-up-card";
import { RecentCard } from "@/components/home/recent-card";
import { getCalendarEvents } from "@/features/calendar/server";
import { SharedRoom } from "@/components/shared-room/shared-room";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { getAppContext, getUserSettings } from "@/features/identity/server";
import { roomProgress } from "@/features/progression/room-level";
import { RoomLevelMeter } from "@/features/progression/room-level-meter";
import { getRoomState } from "@/features/room/server";

export const metadata: Metadata = { title: "Home" };

const JUMP_IN = [
  { href: "/play", label: "Play", hint: "Games for two", icon: Gamepad2 },
  { href: "/chat", label: "Chat", hint: "Say something", icon: MessageCircle },
  { href: "/studio", label: "Studio", hint: "Make something", icon: Palette },
] as const;

async function HomeContent() {
  const [{ viewer, partner }, settings] = await Promise.all([getAppContext(), getUserSettings()]);
  const [room, calendar] = await Promise.all([getRoomState(viewer.roomId), getCalendarEvents(viewer.roomId)]);
  const progress = roomProgress(room.xp);
  const names: Record<string, string> = { [viewer.id]: viewer.displayName, ...(partner ? { [partner.id]: partner.displayName } : {}) };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0">
        <header className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight">{room.name}</h1>
            <p className="mt-0.5 text-ink-soft">
              {viewer.displayName}
              {partner ? ` & ${partner.displayName}` : ""}
            </p>
          </div>
        </header>

        {!partner ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blossom/60 bg-petal/70 px-4 py-3">
            <p className="font-semibold text-rose-deep">Your room is waiting for someone.</p>
            {viewer.isOwner ? (
              <ButtonLink href="/settings" variant="primary" className="py-2">
                Create an invitation
              </ButtonLink>
            ) : null}
          </div>
        ) : null}

        <SharedRoom room={room} me={viewer} partner={partner} reduceMotion={settings.reduceMotion} />
      </div>

      <aside className="flex flex-col gap-5">
        <Card>
          <CardTitle>Your room</CardTitle>
          <div className="mt-3">
            <RoomLevelMeter progress={progress} />
          </div>
        </Card>

        <Card>
          <CardTitle>Coming up</CardTitle>
          <div className="mt-3">
            <ComingUpCard events={calendar} />
          </div>
        </Card>

        <Card>
          <CardTitle>Jump in</CardTitle>
          <ul className="mt-3 grid gap-2">
            {JUMP_IN.map(({ href, label, hint, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="flex items-center gap-3 rounded-md bg-cream px-3.5 py-2.5 shadow-inset transition-colors hover:bg-petal"
                >
                  <Icon size={20} className="text-rose" aria-hidden="true" />
                  <span className="font-bold">{label}</span>
                  <span className="ml-auto text-sm text-ink-soft">{hint}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <RecentCard roomId={viewer.roomId} meId={viewer.id} names={names} />
      </aside>
    </div>
  );
}

export default function HomePage() {
  // The signed-in data streams in behind its own boundary so navigating here is instant.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <HomeContent />
    </Suspense>
  );
}
