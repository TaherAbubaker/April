"use client";

import { Gift, Lock } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { createClient } from "@/lib/supabase/client";

const PassContext = createContext<string | null>(null);
/** The live pass, available only inside an unlocked gate. */
export function useBirthdayPass(): string | null {
  return useContext(PassContext);
}

interface UnlockResult { ok: boolean; token?: string; ttl?: number; locked?: boolean; wait?: number; left?: number }

/**
 * The Birthday Room's lock. The password is checked by the database (birthday_unlock), never here.
 * The pass it returns lives only in this component's memory: leaving the page, refreshing, or coming back from the
 * browser's back button all lose it, so the room is locked again every time.
 */
export function BirthdayGate({ children }: { children: ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const tokenRef = useRef<string | null>(null);

  const lock = useCallback((why?: string) => {
    const t = tokenRef.current;
    tokenRef.current = null;
    setToken(null);
    setPassword("");
    if (why) setMessage(why);
    if (t) void supabase.rpc("birthday_lock", { p_token: t }).then(() => undefined);
  }, [supabase]);

  // Re-lock when the page is left, hidden into the back/forward cache, or unmounted.
  useEffect(() => {
    // Next keeps a page you left alive in the background and shows it again with its state intact. When this effect
    // runs again on such a return, any earlier pass is already ended (see the cleanup below), so the lock screen comes back.
    const returned = setTimeout(() => { if (tokenRef.current === null) lock(); }, 0);
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) lock(); };
    const onHide = () => lock();
    window.addEventListener("pageshow", onShow);
    window.addEventListener("pagehide", onHide);
    return () => {
      clearTimeout(returned);
      window.removeEventListener("pageshow", onShow);
      window.removeEventListener("pagehide", onHide);
      const t = tokenRef.current;
      tokenRef.current = null;
      if (t) void supabase.rpc("birthday_lock", { p_token: t }).then(() => undefined);
    };
  }, [lock, supabase]);

  // The pass is good for 30 minutes of use: while the room is open it is topped up every minute (at most 3 hours in
  // all). If the database says it has run out, the room locks itself.
  useEffect(() => {
    if (!token) return;
    const ping = () => {
      void supabase.rpc("birthday_ping", { p_token: token }).then(({ data, error }) => {
        if (error) return; // a network blip: try again next minute
        if (data === null) lock("The room locked itself after a while. Enter the password again.");
      });
    };
    const t = setInterval(ping, 60 * 1000);
    return () => clearInterval(t);
  }, [token, lock, supabase]);

  // Lockout countdown.
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => Math.max(0, w - 1)), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || wait > 0 || !password) return;
    setBusy(true);
    setMessage(null);
    const attempt = password;
    setPassword("");
    const { data, error } = await supabase.rpc("birthday_unlock", { p_password: attempt });
    setBusy(false);
    if (error || !data) {
      setMessage("Could not check the password just now. Try again.");
      return;
    }
    const r = data as UnlockResult;
    if (r.ok && r.token) {
      tokenRef.current = r.token;
      setToken(r.token);
      return;
    }
    if (r.locked) {
      setWait(r.wait ?? 600);
      setMessage("Too many tries. The door stays shut for a little while.");
    } else {
      setMessage(r.left && r.left > 0 ? `That is not it. ${r.left} ${r.left === 1 ? "try" : "tries"} left.` : "That is not it.");
    }
  };

  if (token) {
    return (
      <>
        <PageHeader
          title="The Birthday Room"
          subtitle="Locked again the moment you leave, refresh or close this page."
          actions={<Button variant="soft" onClick={() => lock("Locked again.")}><Lock size={16} /> Leave and lock</Button>}
        />
        <PassContext.Provider value={token}>
          <div className="max-w-[40rem]">{children}</div>
        </PassContext.Provider>
      </>
    );
  }

  const mins = Math.floor(wait / 60);
  const secs = String(wait % 60).padStart(2, "0");
  return (
    <>
      <PageHeader title="Birthday Room" subtitle="A little room for a special day." />
      <Card className="max-w-md">
        <div className="flex items-center gap-2">
          <Gift className="text-rose" size={22} aria-hidden />
          <CardTitle className="text-xl">The door is locked</CardTitle>
        </div>
        <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-3" autoComplete="off">
          <Field label="Password">
            <Input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={64}
              value={password}
              disabled={busy || wait > 0}
              onChange={(e) => setPassword(e.target.value)}
              aria-describedby="birthday-msg"
            />
          </Field>
          <Button type="submit" disabled={busy || wait > 0 || !password}>{busy ? "Checking…" : "Open the door"}</Button>
          <p id="birthday-msg" role="status" aria-live="polite" className="min-h-5 text-sm text-ink-soft">
            {wait > 0 ? `${message ?? ""} Try again in ${mins}:${secs}.` : message}
          </p>
        </form>
      </Card>
    </>
  );
}
