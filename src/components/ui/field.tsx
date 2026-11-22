import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-bold text-ink">{label}</span>
      {children}
      {hint ? <span className="mt-1.5 block text-sm text-ink-soft">{hint}</span> : null}
    </label>
  );
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "w-full rounded-md border border-linen-deep bg-cream px-3.5 py-2.5 text-ink shadow-inset",
        "placeholder:text-ink-faint focus:border-rose focus:outline-none focus-visible:outline-none",
        "focus:ring-2 focus:ring-rose/30",
        className,
      )}
      {...props}
    />
  );
}

export function FormMessage({ kind, children }: { kind: "error" | "notice"; children: ReactNode }) {
  return (
    <p
      role={kind === "error" ? "alert" : "status"}
      className={cn(
        "rounded-md px-3.5 py-2.5 text-sm font-semibold",
        kind === "error" ? "bg-danger-soft text-danger" : "bg-leaf/20 text-leaf-deep",
      )}
    >
      {children}
    </p>
  );
}
