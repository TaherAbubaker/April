import "server-only";
import { createClient } from "@/lib/supabase/server";
import { fromRow, type CalendarEvent, type EventRow } from "./dates";

export async function getCalendarEvents(roomId: string): Promise<CalendarEvent[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("calendar_events").select("*").eq("room_id", roomId).order("on_date");
  if (error) throw new Error(`Could not load the calendar: ${error.message}`);
  return (data as EventRow[]).map(fromRow);
}
