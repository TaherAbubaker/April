"use client";

import { useActionState } from "react";
import { signUpAction, type FormState } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input } from "@/components/ui/field";

const initial: FormState = {};

export function RegisterForm({ ownerSetup }: { ownerSetup: boolean }) {
  const [state, action, pending] = useActionState(signUpAction, initial);
  return (
    <form action={action} className="space-y-4">
      {ownerSetup ? (
        <FormMessage kind="notice">
          Nobody has set up April yet. You&apos;ll be the owner, and you can invite your person afterwards.
        </FormMessage>
      ) : (
        <Field label="Invitation code" hint="Looks like 1A2B3-C4D5E. It works once.">
          <Input name="inviteCode" autoComplete="off" autoCapitalize="characters" spellCheck={false} required placeholder="XXXXX-XXXXX" />
        </Field>
      )}
      <Field label="What should we call you?">
        <Input name="displayName" autoComplete="nickname" maxLength={40} required />
      </Field>
      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password" hint="At least 8 characters.">
        <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      {state.error ? <FormMessage kind="error">{state.error}</FormMessage> : null}
      {state.notice ? <FormMessage kind="notice">{state.notice}</FormMessage> : null}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Creating your account…" : "Create account"}
      </Button>
    </form>
  );
}
