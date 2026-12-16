"use client";

import { Camera, Check } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { sfx } from "@/features/arcade/sfx";

/** The little camera on a finished game: keeps the moment in the Scrapbook. */
export function KeepMemoryButton({ matchId, className = "" }: { matchId: string; className?: string }) {
  const [state, setState] = useState<{ phase: "idle" | "busy" | "kept" | "error"; id?: string }>({ phase: "idle" });

  const keep = async () => {
    setState({ phase: "busy" });
    const { data, error } = await createClient().rpc("memory_keep", { p_match: matchId });
    if (error || typeof data !== "string") return setState({ phase: "error" });
    sfx.shutter();
    setState({ phase: "kept", id: data });
  };

  if (state.phase === "kept") {
    return (
      <Link href={`/memories/${state.id}`} className={`inline-flex items-center gap-2 rounded-full bg-sun/25 px-4 py-2 text-sm font-bold text-sun hover:bg-sun/35 ${className}`}>
        <Check size={15} aria-hidden="true" /> Kept in your Scrapbook
      </Link>
    );
  }
  return (
    <button type="button" onClick={() => void keep()} disabled={state.phase === "busy"} className={`inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/20 disabled:opacity-60 ${className}`}>
      <Camera size={15} aria-hidden="true" /> {state.phase === "error" ? "Try the camera again" : "Keep this memory"}
    </button>
  );
}
