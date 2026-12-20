"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { CapsulePanel } from "@/components/museum/capsule-panel";
import { friendlyCapsuleError, mapCapsules, type Capsule } from "@/features/memories/capsules";
import { createClient } from "@/lib/supabase/client";

/** The Capsules tab of Memories: the same shelf as the Museum wall, for people who look here first. */
export function CapsulesTab({ initial, names, meId, today }: { initial: Capsule[]; names: Record<string, string>; meId: string; today: string }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [capsules, setCapsules] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const call = useCallback(
    async (fn: string, args: Record<string, unknown>) => {
      setBusy(true);
      setNote(null);
      const { error } = await supabase.rpc(fn, args);
      if (error) setNote(friendlyCapsuleError(error.message));
      const { data } = await supabase.rpc("capsule_list");
      if (data) setCapsules(mapCapsules(data));
      setBusy(false);
      if (!error && fn === "capsule_open") router.refresh(); // the memory it leaves behind
      return !error;
    },
    [supabase, router],
  );

  return (
    <div className="rounded-xl bg-paper p-4 shadow-soft ring-1 ring-linen">
      <p className="font-display text-xl font-semibold">Time capsules</p>
      <p className="text-sm text-ink-soft">Write to the two of you, seal it, and open it together on the day. Nobody can read it before then.</p>
      <CapsulePanel
        capsules={capsules}
        names={names}
        meId={meId}
        today={today}
        busy={busy}
        note={note}
        onCreate={(title, date) => call("capsule_create", { p_title: title, p_unlock_on: date })}
        onAdd={(id, body) => call("capsule_add", { p_capsule: id, p_body: body })}
        onOpen={(id) => call("capsule_open", { p_capsule: id })}
      />
    </div>
  );
}
