"use client";

import { Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AvatarCanvas } from "@/components/avatar/avatar-canvas";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import type { AvatarConfig } from "@/features/room/types";
import {
  ACCESSORY_ITEMS,
  BEARD_ITEMS,
  HAIR_COLORS,
  HAIR_STYLE_ITEMS,
  OUTFIT_ITEMS,
  SHIRT_COLORS,
  SKIN_COLORS,
  configAllowed,
  type Swatch,
  type WardrobeItem,
} from "@/features/room/wardrobe";

const CHIP = "rounded-full border px-3 py-1.5 text-sm font-bold transition-colors";

function Row<T extends string>({ title, items, value, level, onPick }: { title: string; items: WardrobeItem<T>[]; value: T; level: number; onPick(v: T): void }) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-bold text-ink-soft">{title}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((it) => {
          const locked = level < it.minLevel;
          return (
            <button
              key={it.key}
              type="button"
              disabled={locked}
              aria-pressed={value === it.key}
              onClick={() => onPick(it.key)}
              className={`${CHIP} ${value === it.key ? "border-rose bg-petal text-rose-deep" : "border-linen-deep bg-paper text-ink hover:border-blossom"} disabled:cursor-not-allowed disabled:opacity-55`}
            >
              {locked ? <Lock size={12} className="mr-1 inline -mt-0.5" aria-hidden="true" /> : null}
              {it.label}
              {locked ? <span className="ml-1 text-xs font-semibold">Lv {it.minLevel}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Swatches({ title, items, value, level, onPick }: { title: string; items: Swatch[]; value: string; level: number; onPick(v: string): void }) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-bold text-ink-soft">{title}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((it) => {
          const locked = level < it.minLevel;
          const on = value.toLowerCase() === it.color.toLowerCase();
          return (
            <button
              key={it.color}
              type="button"
              disabled={locked}
              aria-label={`${it.label}${locked ? `, unlocks at level ${it.minLevel}` : ""}`}
              aria-pressed={on}
              title={locked ? `${it.label} · level ${it.minLevel}` : it.label}
              onClick={() => onPick(it.color)}
              className={`relative grid size-9 place-items-center rounded-full border-2 transition-transform hover:scale-110 disabled:cursor-not-allowed disabled:hover:scale-100 ${on ? "border-rose ring-2 ring-blossom" : "border-linen-deep"}`}
              style={{ background: it.color, opacity: locked ? 0.45 : 1 }}
            >
              {locked ? <Lock size={13} className="text-white drop-shadow" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function WardrobeCard({ userId, initial, level }: { userId: string; initial: AvatarConfig; level: number }) {
  const router = useRouter();
  const [cfg, setCfg] = useState<AvatarConfig>(initial);
  const [saved, setSaved] = useState<AvatarConfig>(initial);
  const [state, setState] = useState<"idle" | "saving" | "done" | "error">("idle");
  const set = <K extends keyof AvatarConfig>(k: K, v: AvatarConfig[K]) => {
    setCfg((c) => ({ ...c, [k]: v }));
    setState("idle");
  };
  const dirty = JSON.stringify(cfg) !== JSON.stringify(saved);

  const save = async () => {
    if (!configAllowed(cfg, level)) return;
    setState("saving");
    const { error } = await createClient().from("profiles").update({ avatar_config: cfg }).eq("id", userId);
    if (error) {
      setState("error");
      return;
    }
    setSaved(cfg);
    setState("done");
    router.refresh();
  };

  return (
    <div className="mt-4 grid gap-5 sm:grid-cols-[auto_1fr]">
      <div className="flex flex-col items-center gap-3">
        <div className="grid place-items-center rounded-xl bg-petal/70 p-4 ring-1 ring-linen-deep">
          <AvatarCanvas config={cfg} frame="idle0" scale={8} label="Your character" />
        </div>
        <div className="flex gap-2">
          <AvatarCanvas config={cfg} frame="sit" scale={3} />
          <AvatarCanvas config={cfg} frame="wave0" scale={3} />
        </div>
        <p className="text-xs font-bold text-ink-soft">Room level {level}. Everything else unlocks as your room grows.</p>
      </div>
      <div className="space-y-4">
        <Row title="Hair" items={HAIR_STYLE_ITEMS} value={cfg.hairStyle} level={level} onPick={(v) => set("hairStyle", v)} />
        <Swatches title="Hair colour" items={HAIR_COLORS} value={cfg.hair} level={level} onPick={(v) => set("hair", v)} />
        <Row title="Beard" items={BEARD_ITEMS} value={cfg.beard} level={level} onPick={(v) => set("beard", v)} />
        <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-ink-soft">
          <input type="checkbox" className="size-4 accent-rose" checked={cfg.mustache} onChange={(e) => set("mustache", e.target.checked)} /> Moustache
        </label>
        <Row title="Outfit" items={OUTFIT_ITEMS} value={cfg.outfit} level={level} onPick={(v) => set("outfit", v)} />
        <Swatches title="Outfit colour" items={SHIRT_COLORS} value={cfg.shirt} level={level} onPick={(v) => set("shirt", v)} />
        <Row title="Extras" items={ACCESSORY_ITEMS} value={cfg.accessory} level={level} onPick={(v) => set("accessory", v)} />
        <Swatches title="Skin" items={SKIN_COLORS} value={cfg.skin} level={level} onPick={(v) => set("skin", v)} />
        <div className="flex items-center gap-3 pt-1">
          <Button type="button" onClick={() => void save()} disabled={!dirty || state === "saving"}>
            {state === "saving" ? "Saving…" : "Save look"}
          </Button>
          {state === "done" ? <span className="text-sm font-bold text-leaf-dark">Saved. Your room will show it.</span> : null}
          {state === "error" ? <span role="alert" className="text-sm font-bold text-rose-deep">Could not save. Try again.</span> : null}
        </div>
      </div>
    </div>
  );
}
