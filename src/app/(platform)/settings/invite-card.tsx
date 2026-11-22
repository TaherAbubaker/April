"use client";

import { Check, Copy } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/field";
import { createInvitationAction, type InviteState } from "@/features/identity/actions";

const initial: InviteState = {};

export function InviteCard() {
  const [state, action, pending] = useActionState(async () => createInvitationAction(), initial);
  const [copied, setCopied] = useState(false);

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked; the code is visible and selectable either way.
    }
  }

  return (
    <div className="mt-3 space-y-3">
      <p className="text-ink-soft">
        Create a one-time code and send it to the person you want in your room. A new code replaces any earlier one.
      </p>
      {state.code ? (
        <div className="flex flex-wrap items-center gap-3 rounded-md bg-cream px-4 py-3 shadow-inset">
          <code className="select-all font-pixel text-2xl tracking-widest text-rose-deep">{state.code}</code>
          <Button type="button" variant="soft" className="py-1.5" onClick={() => copy(state.code!)}>
            {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      ) : null}
      {state.error ? <FormMessage kind="error">{state.error}</FormMessage> : null}
      {state.notice ? <FormMessage kind="notice">{state.notice}</FormMessage> : null}
      <form action={action}>
        <Button type="submit" disabled={pending}>
          {pending ? "Creating…" : state.code ? "Create a new code" : "Create invitation"}
        </Button>
      </form>
    </div>
  );
}
