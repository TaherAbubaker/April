import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarView } from "@/components/calendar/calendar-view";
import { PageHeader } from "@/components/ui/page-header";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { getCalendarEvents } from "@/features/calendar/server";
import { getAppContext, getUserSettings } from "@/features/identity/server";

export const metadata: Metadata = { title: "Calendar" };

async function CalendarContent() {
  const { viewer, partner } = await getAppContext();
  const [events, settings] = await Promise.all([getCalendarEvents(viewer.roomId), getUserSettings()]);
  return (
    <>
      <PageHeader title="Our calendar" subtitle="Birthdays, anniversaries and the days we are looking forward to. Either of us can add to it." />
      <CalendarView roomId={viewer.roomId} initial={events} partnerName={partner?.displayName ?? null} reduceMotion={settings.reduceMotion} />
    </>
  );
}

export default function CalendarPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CalendarContent />
    </Suspense>
  );
}
