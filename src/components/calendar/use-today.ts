"use client";

import { useEffect, useState } from "react";
import { todayYmd } from "@/features/calendar/dates";

/** Today's local date, null until the browser knows it (so server and client markup match). Rolls over at midnight. */
export function useToday(): string | null {
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setToday(todayYmd());
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5).getTime();
      timer = setTimeout(tick, Math.max(1000, next - now.getTime()));
    };
    timer = setTimeout(tick, 0);
    return () => clearTimeout(timer);
  }, []);
  return today;
}
