import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { mapGiphy } from "@/features/chat/gifs";

/** GIF and sticker search for the chat. The key stays on the server and only signed-in people can search. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ error: "not_signed_in" }, { status: 401 });
  const key = process.env.GIPHY_API_KEY;
  if (!key) return NextResponse.json({ error: "not_configured" }, { status: 503 });

  const type = request.nextUrl.searchParams.get("type") === "stickers" ? "stickers" : "gifs";
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 60);
  const params = new URLSearchParams({ api_key: key, limit: "24", rating: "pg-13", bundle: "messaging_non_clips" });
  if (q) params.set("q", q);
  const res = await fetch(`https://api.giphy.com/v1/${type}/${q ? "search" : "trending"}?${params}`, { signal: AbortSignal.timeout(6000) }).catch(() => null);
  if (!res || !res.ok) return NextResponse.json({ error: "upstream" }, { status: 502 });
  return NextResponse.json({ results: mapGiphy(await res.json()) });
}
