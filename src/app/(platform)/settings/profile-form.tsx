"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input } from "@/components/ui/field";
import type { FormState } from "@/features/auth/actions";
import { updateDisplayNameAction } from "@/features/identity/actions";

const initial: FormState = {};

export function ProfileForm({ initialName }: { initialName: string }) {
  const [state, action, pending] = useActionState(updateDisplayNameAction, initial);
  return (
    <form action={action} className="space-y-3">
      <Field label="Display name">
        <Input name="displayName" defaultValue={initialName} maxLength={40} required />
      </Field>
      {state.error ? <FormMessage kind="error">{state.error}</FormMessage> : null}
      {state.notice ? <FormMessage kind="notice">{state.notice}</FormMessage> : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save name"}
      </Button>
    </form>
  );
}
