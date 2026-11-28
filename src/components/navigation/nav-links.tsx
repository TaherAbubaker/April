"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { ChatBadge, ChatDot } from "./chat-badge";
import { DESTINATIONS } from "./destinations";

function useActive() {
  const pathname = usePathname();
  return (href: string) => pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarLinks() {
  const isActive = useActive();
  return (
    <ul className="flex flex-col gap-1">
      {DESTINATIONS.map(({ href, label, icon: Icon }) => {
        const active = isActive(href);
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-md px-3.5 py-2.5 font-bold transition-colors",
                active ? "bg-petal text-rose-deep shadow-inset" : "text-ink-soft hover:bg-linen/70 hover:text-ink",
              )}
            >
              <Icon size={20} strokeWidth={active ? 2.5 : 2} aria-hidden="true" />
              {label}
              {href === "/chat" ? <ChatBadge /> : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function BottomNavLinks() {
  const isActive = useActive();
  return (
    <ul className="grid grid-cols-7">
      {DESTINATIONS.map(({ href, label, icon: Icon }) => {
        const active = isActive(href);
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-col items-center gap-0.5 px-1 py-2 text-[0.62rem] font-bold",
                active ? "text-rose-deep" : "text-ink-faint",
              )}
            >
              <span className={cn("rounded-full px-3.5 py-1 transition-colors", active && "bg-petal")}>
                <Icon size={20} strokeWidth={active ? 2.5 : 2} aria-hidden="true" />
              </span>
              {label}
              {href === "/chat" ? <ChatDot /> : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
