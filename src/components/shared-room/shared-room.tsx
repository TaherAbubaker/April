"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { ArmchairIcon, Cat, Hand, Heart, Music2, Smile, WifiOff } from "lucide-react";
import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { useMusic } from "@/components/music/music-provider";
import { useRequests } from "@/components/requests/requests-provider";
import { PanelFrame } from "./panels/panel-frame";
import { EmoteWheel } from "./emote-wheel";
import { INTERACTIONS } from "@/features/room/interactions";
import type { HoverInfo, PartyVisual } from "@/features/room/renderer/room-scene";
import {
  ROOM_HEIGHT,
  ROOM_WIDTH,
  type PlacedItem,
  type Person,
  type RoomArea,
  type RoomState,
} from "@/features/room/types";
import { levelForXp } from "@/features/progression/room-level";
import { JukeboxPanel } from "./panels/jukebox-panel";
import { LuckyPanel } from "./panels/lucky-panel";
import { WindowPanel } from "./panels/window-panel";
import { useRoomLife } from "./use-room-life";
import { createSupabaseTransport } from "@/features/room/world/supabase-transport";
import { WorldActionError, type Actor } from "@/features/room/world/types";
import { WorldClient } from "@/features/room/world/world-client";

interface Props {
  room: RoomState;
  me: Person;
  partner: Person | null;
  /** The user's saved "reduce motion" setting (the OS preference is also respected). */
  reduceMotion: boolean;
  /** Which room this is. The Arcade is a second room in the same world. */
  area?: RoomArea;
  /** Birthday Room only: the live pass from the password check. */
  pass?: string;
  /** Museum: a frame or the cabinet was used. */
  onExhibit?: (item: PlacedItem) => void;
  /** Birthday Room: the door, jukebox, cake or a banner flag was used. */
  onParty?: (item: PlacedItem, target: "door" | "music" | "cake" | "flag") => void;
  /** Birthday Room: what the party looks like right now (read every frame). */
  party?: () => PartyVisual;
  /** Museum: what hangs in the frames, drawn over the room (positioned in room percentages). */
  overlay?: ReactNode;
  /** The UNO cabinet: deal the other player in. */
  onUno?: () => void;
  /** When a game is already on the table the cabinet says so. */
  cabinetHint?: string;
  /** What the Arcade scoreboard panel shows. */
  scores?: ReactNode;
  /** Chalk on the Arcade board: who is winning. */
  board?: { heading: string; rows: Array<{ name: string; wins: number }>; note: string };
}

const ERROR_TEXT: Record<string, string> = {
  seat_taken: "Someone's already sitting there.",
  stand_first: "Stand up first.",
  too_far: "Get a little closer first.",
  network: "Couldn't reach the room. Trying again.",
  already_watered: "The fern is still wet from earlier. Try again in a bit.",
  accessory_locked: "Your room needs to level up before she can wear that.",
  too_soon: "Lucky needs a breather. Try again in a moment.",
};

type PanelId = "window" | "jukebox" | "lucky" | "scores";

const BUTTON =
  "inline-flex items-center gap-1.5 rounded-full border border-linen-deep bg-paper px-3.5 py-1.5 text-sm font-bold text-ink-soft shadow-soft transition-colors hover:border-blossom hover:bg-petal hover:text-rose-deep disabled:opacity-50";

export function SharedRoom({ room, me, partner, reduceMotion, area = "home", pass, onExhibit, onParty, party, overlay, onUno, cabinetHint, scores, board }: Props) {
  const arcade = area !== "home"; // away from Home: no Lucky, and the partner label names the room
  const otherRoom = "another room";
  const router = useRouter();
  const requests = useRequests();
  const { life, lifeRef, setLamp, waterFern, setCatAccessory } = useRoomLife(
    room.id,
    room.life,
  );
  const music = useMusic();
  const partyRef = useRef(party);
  useEffect(() => {
    partyRef.current = party;
  }, [party]);
  const musicRef = useRef({
    playing: music.playing,
    together: music.partnerListening && music.hearing,
  });
  useEffect(() => {
    musicRef.current = {
      playing: music.playing,
      together: music.partnerListening && music.hearing,
    };
  }, [music.playing, music.partnerListening, music.hearing]);
  const hostRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<WorldClient | null>(null);
  const [world, setWorld] = useState<WorldClient | null>(null);
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [panel, setPanel] = useState<PanelId | null>(null);
  const [wheel, setWheel] = useState<{ x: number; y: number } | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  const people = useMemo(() => (partner ? [me, partner] : [me]), [me, partner]);

  const run = useCallback(
    async (action: () => Promise<void>) => {
      try {
        await action();
      } catch (error) {
        const code = error instanceof WorldActionError ? error.code : "network";
        showToast(ERROR_TEXT[code] ?? ERROR_TEXT.network);
      }
    },
    [showToast],
  );

  // What the scene calls into. Kept in a ref so the long-lived Phaser game never needs rebuilding.
  const actions = useRef<RoomActions>({
    floor: noop,
    item: noop,
    cat: noop,
    hover: noop,
    person: noop,
  });
  useEffect(() => {
    actions.current = {
      hover: setHover,
      person: (person) => {
        const w = worldRef.current;
        if (!w) return;
        setPanel(null);
        const p = w.positionOf(person);
        setWheel({ x: p.x, y: p.y - (person.seatId ? 12 : 12) });
      },
      floor: (x, y) => {
        const w = worldRef.current;
        if (!w) return;
        setPanel(null);
        void run(() => w.move(x, y));
      },
      item: (item) => {
        const w = worldRef.current;
        const def = item.interaction ? INTERACTIONS[item.interaction] : null;
        if (!w || !def) return;
        const action = def.action;
        if (action.kind === "sit") {
          const seatId = w.pickSeat(item.id, item.x, item.seats);
          if (!seatId) return showToast(ERROR_TEXT.seat_taken);
          void run(() => w.sit(seatId));
        } else if (action.kind === "lamp" || action.kind === "water") {
          // Walk over to it first, then do the thing, so both screens see you go there.
          const nearX = Math.min(
            308,
            Math.max(12, item.x + (item.x > 160 ? -14 : 14)),
          );
          const nearY = Math.min(172, Math.max(130, item.y));
          void run(() =>
            w.moveThen(nearX, nearY, () => {
              const turnedOn = !lifeRef.current.lampOn;
              const act =
                action.kind === "lamp"
                  ? setLamp(!lifeRef.current.lampOn)
                  : waterFern();
              void act.then((error) => {
                if (!error) {
                  if (action.kind === "lamp") showToast(turnedOn ? "Lamp on. It glows warmest after dark." : "Lamp off.");
                  return;
                }
                showToast(
                  ERROR_TEXT[
                    error.match(/already_watered/)?.[0] ?? "network"
                  ] ?? ERROR_TEXT.network,
                );
              });
            }),
          );
        } else if (action.kind === "panel") {
          setPanel(action.panel);
        } else if (action.kind === "route") {
          // Walk over to it first (so you see yourself go), then step through.
          const nearX = Math.min(308, Math.max(12, item.x + (item.x > 160 ? -16 : 16)));
          const nearY = Math.min(172, Math.max(138, item.y));
          void run(() => w.moveThen(nearX, nearY, () => router.push(action.href)));
        } else if (action.kind === "birthday") {
          if (action.target === "flag") {
            onParty?.(item, action.target);
          } else {
            // walk over first, so you see yourself go there
            const nearX = Math.min(308, Math.max(12, item.x + (item.x > 160 ? -18 : 18)));
            const nearY = Math.min(172, Math.max(138, item.y));
            void run(() => w.moveThen(nearX, nearY, () => onParty?.(item, action.target)));
          }
        } else if (action.kind === "exhibit") {
          onExhibit?.(item);
        } else if (action.kind === "uno") {
          onUno?.();
        } else {
          showToast(`${def.label}: ${action.arrives}`);
        }
      },
      cat: (cat) => {
        const w = worldRef.current;
        if (!w) return;
        void run(async () => {
          const mine = w.me();
          if (mine && w.distanceBetween(mine, cat) > 34) {
            const spot = w.approachPointForCat(cat);
            await w.moveThen(spot.x, spot.y, () => void run(() => w.petCat()));
          } else {
            await w.petCat();
          }
        });
      },
    };
  }, [router, run, showToast, setLamp, waterFern, lifeRef, onUno, onExhibit, onParty]);

  // The shared world: one WorldClient per open room, fed by Supabase Realtime.
  useEffect(() => {
    const supabase = createClient();
    const client = new WorldClient(
      createSupabaseTransport(supabase, room.id, me.id),
      { selfUserId: me.id, area },
    );
    worldRef.current = client;
    // Arrive through the door before drawing anything, so you never flash up in the wrong room.
    void client
      .start()
      .then(() => client.enter(area, pass).catch(() => undefined))
      .then(() => setWorld(client));
    return () => {
      client.stop();
      worldRef.current = null;
      setWorld(null);
    };
  }, [room.id, me.id, area, pass]);

  // The Phaser game renders whatever the world says.
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !world) return;

    let game: import("phaser").Game | null = null;
    let cancelled = false;
    let zoom = 0;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;

    const reduced =
      reduceMotion ||
      (typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const hourParam =
      process.env.NODE_ENV !== "production"
        ? new URLSearchParams(window.location.search).get("hour")
        : null;
    const hourOverride =
      hourParam !== null && Number.isFinite(Number(hourParam))
        ? Number(hourParam)
        : undefined;

    const query =
      process.env.NODE_ENV !== "production"
        ? new URLSearchParams(window.location.search)
        : null;
    const ambienceOverride = query
      ? { season: query.get("season"), weather: query.get("weather") }
      : undefined;

    async function start() {
      try {
        const { createRoomGame, pickZoom } =
          await import("@/features/room/renderer/create-room-game");
        if (cancelled || !host) return;
        zoom = pickZoom(
          host.clientWidth || ROOM_WIDTH * 3,
          window.devicePixelRatio || 1,
        );
        game = createRoomGame(
          host,
          {
            room,
            people,
            meId: me.id,
            area,
            world: world!,
            life: () => lifeRef.current,
            music: () => musicRef.current,
            party: () => partyRef.current?.() ?? { candles: false, flag: null, blownAt: null, playing: false },
            reducedMotion: reduced,
            hourOverride,
            ambienceOverride,
            hooks: {
              onFloorClick: (x, y) => actions.current.floor(x, y),
              onItemClick: (item) => actions.current.item(item),
              onCatClick: (cat) => actions.current.cat(cat),
              onPersonClick: (person) => actions.current.person(person),
              onHover: (info) => actions.current.hover(info),
              onError: () => setStatus("error"),
            },
          },
          zoom,
        );
        setStatus("ready");
      } catch (error) {
        console.error("Failed to start the room", error);
        if (!cancelled) setStatus("error");
      }
    }
    void start();

    // Rebuild only when the best integer zoom changes, to keep pixels crisp.
    const observer = new ResizeObserver(() => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(async () => {
        if (cancelled || !game || !host.clientWidth) return;
        const { pickZoom } =
          await import("@/features/room/renderer/create-room-game");
        if (pickZoom(host.clientWidth, window.devicePixelRatio || 1) !== zoom) {
          game.destroy(true);
          game = null;
          void start();
        }
      }, 250);
    });
    observer.observe(host);

    return () => {
      cancelled = true;
      observer.disconnect();
      if (resizeTimer) clearTimeout(resizeTimer);
      game?.destroy(true);
      game = null;
    };
  }, [world, room, people, reduceMotion, lifeRef, musicRef, me.id, area]);

  const snapshot = useSyncExternalStore(
    world ? world.subscribe : noopSubscribe,
    world ? world.getSnapshot : emptySnapshot,
    emptySnapshot,
  );
  const mine = world?.me();
  const seated = mine?.activity === "sit";
  const partnerOnline = partner ? snapshot.online.has(partner.id) : false;
  // Only counts as "here" when they are standing in this same room.
  const partnerHere = partner && world ? partnerOnline && world.actors().some((a) => a.userId === partner.id) : false;

  const boardItem = useMemo(() => room.furniture.find((i) => i.key === "arc_board"), [room.furniture]);

  const shortcuts = useMemo(() => {
    const seen = new Set<string>();
    const list: PlacedItem[] = [];
    for (const item of room.furniture) {
      if (
        item.interaction &&
        INTERACTIONS[item.interaction].ready &&
        !seen.has(item.interaction)
      ) {
        seen.add(item.interaction);
        list.push(item);
      }
    }
    return list;
  }, [room.furniture]);

  return (
    <div>
      <div className="relative">
        <div className="rounded-xl bg-wood p-2.5 shadow-lift ring-1 ring-wood-dark/40 sm:p-3">
          <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-petal" style={{ containerType: "inline-size" }}>
            <div
              ref={hostRef}
              className="pixelated absolute inset-0 touch-manipulation"
              role="img"
              aria-label={`${room.name}: a cozy side-view room with ${me.displayName}${partner ? `, ${partner.displayName}` : ""}${arcade ? "" : " and Lucky the cat"}. Click the floor to walk, or use the buttons below.`}
            />

            {status === "loading" ? (
              <div className="absolute inset-0 grid place-items-center text-sm font-bold text-ink-soft">
                Building your room…
              </div>
            ) : null}
            {status === "error" ? (
              <div
                role="alert"
                className="absolute inset-0 grid place-items-center p-6 text-center text-sm font-bold text-danger"
              >
                The room couldn&apos;t load in this browser.
              </div>
            ) : null}

            {snapshot.status === "reconnecting" && status === "ready" ? (
              <div
                role="status"
                className="absolute left-3 top-3 z-10 flex items-center gap-1.5 rounded-full bg-ink/90 px-3 py-1 text-xs font-bold text-cream"
              >
                <WifiOff size={14} aria-hidden="true" /> Reconnecting…
              </div>
            ) : null}

            {board && boardItem ? (
              <div
                className="pointer-events-none absolute z-[5] flex flex-col items-center justify-center text-center font-pixel leading-tight text-[#efe9d6]"
                style={{
                  left: `${((boardItem.x - boardItem.width / 2 + 4) / ROOM_WIDTH) * 100}%`,
                  top: `${((boardItem.y - boardItem.height + 4) / ROOM_HEIGHT) * 100}%`,
                  width: `${((boardItem.width - 8) / ROOM_WIDTH) * 100}%`,
                  height: `${((boardItem.height - 12) / ROOM_HEIGHT) * 100}%`,
                }}
                role="group"
                aria-label={`${board.rows.map((r) => `${r.name} ${r.wins}`).join(", ")}. ${board.note}`}
              >
                <span style={{ fontSize: "2.3cqw", letterSpacing: "0.12em", opacity: 0.75 }}>{board.heading}</span>
                {board.rows.map((r) => (
                  <span key={r.name} className="flex w-full justify-between px-[1.6cqw]" style={{ fontSize: "3cqw", marginTop: "0.5cqw" }}>
                    <span className="truncate">{r.name.slice(0, 8)}</span>
                    <span>{r.wins}</span>
                  </span>
                ))}
                <span style={{ fontSize: "2.1cqw", marginTop: "0.6cqw", opacity: 0.8 }}>{board.note}</span>
              </div>
            ) : null}

            {overlay}

            {wheel ? (
              <EmoteWheel
                x={wheel.x}
                y={wheel.y}
                roomWidth={ROOM_WIDTH}
                roomHeight={ROOM_HEIGHT}
                onClose={() => setWheel(null)}
                onPick={(key) => {
                  setWheel(null);
                  if (world) void run(() => world.bubble(key));
                }}
              />
            ) : null}

            {hover ? (
              <div
                className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md bg-ink px-3 py-1.5 text-center shadow-lift"
                style={{
                  left: `${(hover.x / ROOM_WIDTH) * 100}%`,
                  top: `${(hover.y / ROOM_HEIGHT) * 100}%`,
                }}
              >
                <p className="text-sm font-bold leading-tight text-cream">
                  {hover.label}
                </p>
                <p className="text-xs leading-tight text-petal">{cabinetHint && hover.label === "UNO cabinet" ? cabinetHint : hover.hint}</p>
              </div>
            ) : null}

            <div
              aria-live="polite"
              className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center px-4"
            >
              {toast ? (
                <p className="rounded-full bg-ink/90 px-4 py-2 text-center text-sm font-bold text-cream shadow-lift">
                  {toast}
                </p>
              ) : null}
            </div>
          </div>
        </div>
        {panel === "window" ? (
          <WindowPanel onClose={() => setPanel(null)} />
        ) : null}
        {panel === "scores" && scores ? (
          <PanelFrame title="Scoreboard" onClose={() => setPanel(null)}>
            {scores}
          </PanelFrame>
        ) : null}
        {panel === "jukebox" ? (
          <JukeboxPanel
            onClose={() => setPanel(null)}
            partnerName={partner?.displayName ?? null}
          />
        ) : null}
        {panel === "lucky" ? (
          <LuckyPanel
            onClose={() => setPanel(null)}
            accessories={room.catAccessories}
            roomLevel={levelForXp(life.xp)}
            wearing={life.catAccessory}
            disabled={!world}
            onPet={() => {
              const cat = world?.actors().find((x) => x.kind === "cat");
              if (cat) actions.current.cat(cat);
            }}
            onPlay={() => {
              const w = world;
              const cat = w?.actors().find((x) => x.kind === "cat");
              if (!w || !cat) return;
              void run(async () => {
                const me = w.me();
                if (me && w.distanceBetween(me, cat) > 34) {
                  const spot = w.approachPointForCat(cat);
                  await w.moveThen(
                    spot.x,
                    spot.y,
                    () => void run(() => w.playWithCat()),
                  );
                } else {
                  await w.playWithCat();
                }
              });
            }}
            onWear={(key) => {
              void setCatAccessory(key).then((error) => {
                if (!error) return;
                showToast(
                  ERROR_TEXT[
                    error.match(/accessory_locked/)?.[0] ?? "network"
                  ] ?? ERROR_TEXT.network,
                );
              });
            }}
          />
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={BUTTON}
          disabled={!world}
          onClick={() => {
            const mine = world?.me();
            if (!world || !mine) return;
            const p = world.positionOf(mine);
            setPanel(null);
            setWheel({ x: p.x, y: p.y - 12 });
          }}
        >
          <Smile size={16} aria-hidden="true" /> React
        </button>
        <button
          type="button"
          className={BUTTON}
          disabled={!world}
          onClick={() => world && void run(() => world.emote("wave"))}
        >
          <Hand size={16} aria-hidden="true" /> Wave
        </button>
        <button
          type="button"
          className={BUTTON}
          disabled={!world}
          onClick={() => world && void run(() => world.emote("dance"))}
        >
          <Music2 size={16} aria-hidden="true" /> Dance
        </button>
        <button
          type="button"
          className={BUTTON}
          disabled={!world || !partner}
          title={
            partner
              ? `Let ${partner.displayName} know you're thinking of them`
              : "Your person hasn't joined yet"
          }
          onClick={async () => {
            if (!world || !partner) return;
            void run(() => world.emote("wave"));
            const error = await requests.send("nudge");
            showToast(
              error ??
                `Sent. ${partner.displayName} will see it wherever they are.`,
            );
          }}
        >
          <Heart size={16} aria-hidden="true" /> Nudge
        </button>
        {arcade ? null : (
          <button
            type="button"
            className={BUTTON}
            onClick={() => setPanel((p) => (p === "lucky" ? null : "lucky"))}
          >
            <Cat size={16} aria-hidden="true" /> Lucky
          </button>
        )}
        {seated ? (
          <button
            type="button"
            className={BUTTON}
            onClick={() => world && void run(() => world.stand())}
          >
            <ArmchairIcon size={16} aria-hidden="true" /> Stand up
          </button>
        ) : null}
        <p className="ml-auto text-sm text-ink-soft" aria-live="polite">
          {partner
            ? partnerHere
              ? `${partner.displayName} is here`
              : partnerOnline
                ? `${partner.displayName} is in ${otherRoom}`
                : `${partner.displayName} isn't here right now`
            : "Waiting for your person"}
        </p>
      </div>

      <nav aria-label="Around the room" className="mt-3 flex flex-wrap gap-2">
        {shortcuts.map((item) => {
          const def = INTERACTIONS[item.interaction!];
          return (
            <button
              key={item.interaction}
              type="button"
              onClick={() => actions.current.item(item)}
              className={BUTTON}
              title={def.hint}
            >
              {def.action.kind === "sit" ? item.name : def.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

interface RoomActions {
  floor(x: number, y: number): void;
  item(item: PlacedItem): void;
  cat(cat: Actor): void;
  hover(info: HoverInfo | null): void;
  person(person: Actor): void;
}
function noop() {}

const EMPTY = {
  status: "connecting" as const,
  online: new Set<string>() as ReadonlySet<string>,
  version: 0,
};
function emptySnapshot() {
  return EMPTY;
}
function noopSubscribe() {
  return () => {};
}
