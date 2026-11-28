import { BookHeart, CalendarHeart, Gamepad2, House, MessageCircle, Palette, Trophy, type LucideIcon } from "lucide-react";

export interface Destination {
  href: string;
  label: string;
  icon: LucideIcon;
}

/** The main destinations, in navigation order. */
export const DESTINATIONS: readonly Destination[] = [
  { href: "/home", label: "Home", icon: House },
  { href: "/play", label: "Play", icon: Gamepad2 },
  { href: "/chat", label: "Chat", icon: MessageCircle },
  { href: "/calendar", label: "Calendar", icon: CalendarHeart },
  { href: "/studio", label: "Studio", icon: Palette },
  { href: "/progress", label: "Progress", icon: Trophy },
  { href: "/memories", label: "Memories", icon: BookHeart },
];
