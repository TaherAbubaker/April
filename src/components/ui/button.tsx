import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "soft" | "ghost";

const base =
  "inline-flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-[0.95rem] font-bold " +
  "transition-[transform,background-color,box-shadow] duration-150 active:translate-y-px " +
  "disabled:cursor-not-allowed disabled:opacity-60";

const variants: Record<Variant, string> = {
  primary: "bg-rose text-white shadow-soft hover:bg-rose-deep",
  soft: "bg-petal text-rose-deep hover:bg-blossom/60",
  ghost: "text-ink-soft hover:bg-linen/70 hover:text-ink",
};

export function Button({ variant = "primary", className, ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={cn(base, variants[variant], className)} {...props} />;
}

export function ButtonLink({ variant = "primary", className, ...props }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={cn(base, variants[variant], className)} {...props} />;
}
