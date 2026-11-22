"use client";

import { useEffect } from "react";

/** Applies the signed-in user's saved "reduce motion" choice to <html data-motion>. */
export function MotionPreference({ reduced }: { reduced: boolean }) {
  useEffect(() => {
    const root = document.documentElement;
    if (reduced) root.dataset.motion = "reduced";
    else delete root.dataset.motion;
    return () => {
      delete root.dataset.motion;
    };
  }, [reduced]);
  return null;
}
