"use client";

import { ImagePlus } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { BUCKET, MAX_PHOTOS, photoPaths, pickProblem, preparePhoto } from "@/features/memories/photo";

/** Resize, upload and attach pictures to a memory. Returns how many went in and what to tell the person about the rest. */
export async function uploadPhotos(roomId: string, memoryId: string, files: File[], slots: number): Promise<{ added: number; notes: string[] }> {
  const supabase = createClient();
  const notes: string[] = [];
  let added = 0;
  for (const file of files) {
    if (added >= slots) {
      notes.push(`Only ${MAX_PHOTOS} photos fit on one page, so the rest stayed behind.`);
      break;
    }
    const problem = pickProblem(file);
    if (problem) { notes.push(`${file.name}: ${problem}`); continue; }
    try {
      const prepared = await preparePhoto(file);
      const { path, thumb } = photoPaths(roomId, memoryId, crypto.randomUUID());
      const up = await supabase.storage.from(BUCKET).upload(path, prepared.full, { contentType: "image/jpeg" });
      if (up.error) throw up.error;
      const upThumb = await supabase.storage.from(BUCKET).upload(thumb, prepared.thumb, { contentType: "image/jpeg" });
      if (upThumb.error) throw upThumb.error;
      const { error } = await supabase.rpc("memory_add_photo", { p_memory: memoryId, p_path: path, p_thumb: thumb, p_width: prepared.width, p_height: prepared.height });
      if (error) throw error;
      added += 1;
    } catch {
      notes.push(`${file.name}: that one wouldn't go through.`);
    }
  }
  return { added, notes };
}

/** The "Add photos" button for a memory that already exists. */
export function AddPhotos({ roomId, memoryId, have, onDone }: { roomId: string; memoryId: string; have: number; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<string[]>([]);
  const room = MAX_PHOTOS - have;

  if (room <= 0) return <p className="text-sm text-ink-faint">Four photos is a full page. Remove one to make room.</p>;
  return (
    <div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (!files.length) return;
          setBusy(true);
          const out = await uploadPhotos(roomId, memoryId, files, room);
          setBusy(false);
          setNotes(out.notes);
          if (out.added) onDone();
        }}
      />
      <Button variant="soft" disabled={busy} onClick={() => input.current?.click()}>
        <ImagePlus size={16} aria-hidden="true" /> {busy ? "Developing…" : have ? "Add more photos" : "Add photos"}
      </Button>
      {notes.map((n) => <p key={n} role="status" className="mt-1 text-sm text-danger">{n}</p>)}
    </div>
  );
}
