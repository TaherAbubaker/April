import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { EMPTY_SCOREBOARD, type Scoreboard } from "./uno";
import { EMPTY_OVERVIEW, type Overview } from "@/features/progression/overview";

/** The running score between the two of you, worked out by the database. */
export async function getScoreboard(): Promise<Scoreboard> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.rpc("game_scoreboard");
  return data ? (data as Scoreboard) : EMPTY_SCOREBOARD;
}

/** Everything the Progress page shows, from real finished matches. */
export async function getProgressOverview(): Promise<Overview> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.rpc("progress_overview");
  return data ? (data as Overview) : EMPTY_OVERVIEW;
}
