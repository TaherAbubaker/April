import { BookHeart, CalendarHeart, Gamepad2, Gift, House, Landmark, MessageCircle, Palette, Trophy, type LucideIcon } from "lucide-react";

export interface Destination {
  href: string;
  label: string;
  icon: LucideIcon;
  /** On a phone, "more" destinations live behind one extra button so the bar stays thumb-sized. */
  more?: boolean;
}

/** The main destinations, in navigation order. */
export const DESTINATIONS: readonly Destination[] = [
  { href: "/home", label: "Home", icon: House },
  { href: "/play", label: "Play", icon: Gamepad2 },
  { href: "/chat", label: "Chat", icon: MessageCircle },
  { href: "/calendar", label: "Calendar", icon: CalendarHeart, more: true },
  { href: "/studio", label: "Studio", icon: Palette },
  { href: "/progress", label: "Progress", icon: Trophy, more: true },
  { href: "/memories", label: "Memories", icon: BookHeart },
  { href: "/museum", label: "Museum", icon: Landmark },
  // Reachable only from here: Home never links to it, and the room asks for its password on every visit.
  { href: "/birthday", label: "Birthday Room", icon: Gift, more: true },
];
