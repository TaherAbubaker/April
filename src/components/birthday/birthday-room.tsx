"use client";

import { SharedRoom } from "@/components/shared-room/shared-room";
import type { Person, RoomState } from "@/features/room/types";
import { useBirthdayPass } from "./birthday-gate";

interface Props {
  room: RoomState;
  me: Person;
  partner: Person | null;
  reduceMotion: boolean;
}

/** The Birthday Room's pixel scene. It only mounts inside an unlocked gate, and enters the world with that pass. */
export function BirthdayRoom({ room, me, partner, reduceMotion }: Props) {
  const pass = useBirthdayPass();
  if (!pass) return null;
  return <SharedRoom room={room} me={me} partner={partner} reduceMotion={reduceMotion} area="birthday" pass={pass} />;
}
