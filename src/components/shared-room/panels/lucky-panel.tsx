"use client";

import { Lock } from "lucide-react";
import type { CatAccessory } from "@/features/room/types";
import { PanelFrame } from "./panel-frame";

interface Props {
  onClose(): void;
  accessories: CatAccessory[];
  roomLevel: number;
  wearing: string | null;
  disabled: boolean;
  onPlay(): void;
  onPet(): void;
  onWear(key: string | null): void;
}

const OPTION = "rounded-lg border px-2 py-1.5 text-left text-xs font-bold transition-colors disabled:cursor-not-allowed";

export function LuckyPanel({ onClose, accessories, roomLevel, wearing, disabled, onPlay, onPet, onWear }: Props) {
  return (
    <PanelFrame title="Lucky" onClose={onClose}>
      <p className="mt-1 text-sm text-ink-soft">Your tortoiseshell. She naps, grooms and chases yarn when she feels like it.</p>
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={disabled} onClick={onPet} className="flex-1 rounded-full bg-rose px-3 py-1.5 text-sm font-bold text-white hover:bg-rose-deep disabled:opacity-50">
          Pet her
        </button>
        <button type="button" disabled={disabled} onClick={onPlay} className="flex-1 rounded-full border border-rose px-3 py-1.5 text-sm font-bold text-rose-deep hover:bg-petal disabled:opacity-50">
          Play
        </button>
      </div>

      <p className="mt-3 text-sm font-bold">Dress her up</p>
      <p className="text-xs text-ink-soft">New things unlock as your room levels up. You&apos;re at level {roomLevel}.</p>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => onWear(null)}
          aria-pressed={wearing === null}
          className={`${OPTION} ${wearing === null ? "border-rose bg-petal text-rose-deep" : "border-linen-deep text-ink-soft hover:border-blossom"}`}
        >
          Nothing
        </button>
        {accessories.map((a) => {
          const locked = roomLevel < a.minLevel;
          const active = wearing === a.key;
          return (
            <button
              key={a.key}
              type="button"
              disabled={locked}
              onClick={() => onWear(a.key)}
              aria-pressed={active}
              className={`${OPTION} ${active ? "border-rose bg-petal text-rose-deep" : "border-linen-deep text-ink-soft hover:border-blossom"} ${locked ? "opacity-60" : ""}`}
            >
              {a.name}
              {locked ? (
                <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold">
                  <Lock size={11} aria-hidden="true" /> Level {a.minLevel}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-ink-soft">Both of you see what she&apos;s wearing.</p>
    </PanelFrame>
  );
}
