"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  Box,
  Check,
  Copy,
  ExternalLink,
  Grid2x2,
  Link2,
  RotateCw,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { SpecimenArt } from "@/app/components/art/SpecimenArt";
import { RoomStage } from "@/app/components/model/RoomStage";
import {
  Button,
  IconTile,
  LeafHeading,
  ScrollFade,
  Segmented,
  Select,
  TextInput,
  chipClasses,
} from "@/app/components/ui";
import { PlannerBackdropPicker } from "@/app/components/tools/PlannerBackdropPicker";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import {
  catalogOf,
  clampInto,
  estimateRating,
  footprint,
  freeSpot,
  HOUSES,
  levelOf,
  MAX_ITEMS_PER_ROOM,
  MAX_SIDE,
  MIN_SIDE,
  nextTurn,
  overlapping,
  planFromSearch,
  resize,
  roomsFor,
  shopTotal,
  writePlanParams,
  type Placed,
  type PlannerPiece,
  type Room,
  type Surface,
} from "@/lib/house-plan";
import {
  backdropClass,
  backdropFromSearch,
  chosenBackdrop,
  shownBackdrop,
  useStoredBackdrop,
  writeBackdropParam,
  type PlannerBackdrop,
} from "@/lib/planner-backdrop";
import { normalizeQuery } from "@/lib/search-index";
import { MODELS_URL } from "@/lib/site";
import { FURNITURE_CATEGORIES, type FurnitureCategory } from "@/types/game-data";

const PAGE = 48;
const SIDES = Array.from({ length: MAX_SIDE - MIN_SIDE + 1 }, (_, index) => MIN_SIDE + index);
const ICON_BUTTON =
  "inline-flex size-10 cursor-pointer items-center justify-center rounded-ctl border border-line-strong bg-chip text-ink transition-colors duration-150 hover:border-line-strong";

function isCategory(value: string): value is FurnitureCategory {
  return (FURNITURE_CATEGORIES as readonly string[]).includes(value);
}

const WRITE_DELAY_MS = 300;
const TOAST_MS = 4000;
const STEPS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
const START = roomsFor(1);

function subscribeHistory(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

function readSearch(): string {
  return window.location.search;
}

function planUrl(rooms: readonly Room[], backdrop: PlannerBackdrop | null): URL {
  const url = new URL(window.location.href);
  writePlanParams(url.searchParams, rooms);
  writeBackdropParam(url.searchParams, backdrop);
  return url;
}

const FACING = [
  "bottom-0.5 left-1/2 -translate-x-1/2",
  "top-1/2 left-0.5 -translate-y-1/2 rotate-90",
  "top-0.5 left-1/2 -translate-x-1/2 rotate-180",
  "top-1/2 right-0.5 -translate-y-1/2 -rotate-90",
] as const;

export function HousePlanner({
  pieces,
  houseNames,
}: {
  pieces: PlannerPiece[];
  houseNames: Record<number, string>;
}) {
  const t = useTranslations("planner");
  const tAll = useTranslations();
  const format = useSiteFormatter();
  const uid = useId();
  const catalog = useMemo(() => catalogOf(pieces), [pieces]);

  const search = useSyncExternalStore(subscribeHistory, readSearch, () => "");
  const saved = useMemo(
    () => planFromSearch(search, catalog),
    [search, catalog],
  );
  const [picked, setPicked] = useState<PlannerBackdrop | null>(null);
  const [stored, storeBackdrop] = useStoredBackdrop();
  const chosen = chosenBackdrop(picked, backdropFromSearch(search), stored);
  const backdrop = shownBackdrop(chosen);
  const [edited, setEdited] = useState<Room[] | null>(null);
  const rooms = edited ?? saved ?? START;
  const setRooms = (update: (all: Room[]) => Room[]) =>
    setEdited((current) => update(current ?? saved ?? START));
  const [at, setAt] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<FurnitureCategory | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [copied, setCopied] = useState(false);
  const [solid, setSolid] = useState(false);
  const [said, setSaid] = useState("");
  const [added, setAdded] = useState<{ name: string; stamp: number } | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ index: number; dx: number; dy: number } | null>(null);

  useEffect(() => {
    if (!edited) return;
    const timer = window.setTimeout(
      () => window.history.replaceState(window.history.state, "", planUrl(edited, chosen)),
      WRITE_DELAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [edited, chosen]);

  useEffect(() => {
    if (!added) return;
    const timer = window.setTimeout(() => setAdded(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [added]);

  const roomIndex = Math.min(at, rooms.length - 1);
  const room = rooms[roomIndex];
  const level = levelOf(rooms);
  const clashes = useMemo(() => overlapping(room, catalog), [room, catalog]);
  const totals = useMemo(() => shopTotal(rooms, catalog), [rooms, catalog]);
  const count = rooms.reduce((sum, each) => sum + each.items.length, 0);
  const active = selected !== null ? room.items[selected] : undefined;
  const rating = useMemo(() => estimateRating(rooms, catalog), [rooms, catalog]);
  const modelUrl = (id: string | undefined) => {
    const piece = id ? catalog.get(id) : undefined;
    return piece?.model && MODELS_URL ? `${MODELS_URL}/e/furniture.${piece.id}.glb` : null;
  };
  const floorUrl = modelUrl(room.floor);
  const wallUrl = modelUrl(room.wall);
  const scene = useMemo(
    () => ({
      w: room.w,
      h: room.h,
      floor: floorUrl,
      wall: wallUrl,
      selected,
      pieces: room.items.flatMap((item) => {
        const piece = catalog.get(item.id);
        return piece
          ? [
              {
                url: piece.model && MODELS_URL ? `${MODELS_URL}/e/furniture.${piece.id}.glb` : null,
                x: item.x,
                y: item.y,
                w: piece.w,
                h: piece.h,
                turn: item.turn,
              },
            ]
          : [];
      }),
    }),
    [room, catalog, selected, floorUrl, wallUrl],
  );
  const activePiece = active ? catalog.get(active.id) : undefined;

  const furniture = useMemo(() => pieces.filter((piece) => !piece.surface), [pieces]);
  const coverings = useMemo(
    () => ({
      floor: pieces.filter((piece) => piece.surface === "floor"),
      wall: pieces.filter((piece) => piece.surface === "wall"),
    }),
    [pieces],
  );
  const categories = useMemo(
    () => FURNITURE_CATEGORIES.filter((key) => furniture.some((piece) => piece.category === key)),
    [furniture],
  );
  const matches = useMemo(() => {
    const q = normalizeQuery(query);
    return furniture.filter(
      (piece) =>
        (!category || piece.category === category) &&
        (!q || normalizeQuery(piece.name).includes(q)),
    );
  }, [furniture, query, category]);

  function chooseBackdrop(id: PlannerBackdrop) {
    setPicked(id);
    storeBackdrop(id);
  }

  function changeRoom(update: (current: Room) => Room) {
    setRooms((all) => all.map((each, index) => (index === roomIndex ? update(each) : each)));
  }

  function pickHouse(houseLevel: number) {
    setRooms(() => roomsFor(houseLevel));
    setAt(0);
    setSelected(null);
  }

  function add(piece: PlannerPiece) {
    if (room.items.length >= MAX_ITEMS_PER_ROOM) return;
    setSelected(room.items.length);
    setAdded({ name: piece.name, stamp: Date.now() });
    changeRoom((current) => ({
      ...current,
      items: [...current.items, freeSpot(current, catalog, piece)],
    }));
  }

  function changeItem(index: number, update: (item: Placed) => Placed) {
    changeRoom((current) => ({
      ...current,
      items: current.items.map((item, position) => {
        const piece = catalog.get(item.id);
        return position === index && piece ? clampInto(current, update(item), piece) : item;
      }),
    }));
  }

  function cover(surface: Surface, id: string) {
    changeRoom((current) => {
      const next = { ...current };
      if (id) next[surface] = id;
      else delete next[surface];
      return next;
    });
  }

  function remove(index: number) {
    setSelected(null);
    changeRoom((current) => ({
      ...current,
      items: current.items.filter((_, position) => position !== index),
    }));
  }

  function onPieceKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const item = room.items[index];
    const piece = item ? catalog.get(item.id) : undefined;
    if (!item || !piece) return;
    const step = STEPS[event.key];
    if (step) {
      event.preventDefault();
      setSelected(index);
      const next = clampInto(room, { ...item, x: item.x + step[0], y: item.y + step[1] }, piece);
      changeItem(index, () => next);
      setSaid(t("moved", { name: piece.name, x: next.x + 1, y: next.y + 1 }));
    } else if (event.key === "r" || event.key === "R") {
      event.preventDefault();
      setSelected(index);
      changeItem(index, (each) => ({ ...each, turn: nextTurn(each.turn) }));
      setSaid(t("turned", { name: piece.name }));
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      remove(index);
      setSaid(t("removed", { name: piece.name }));
      grid.current?.focus();
    }
  }

  function showRoom() {
    setAdded(null);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    stage.current?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
  }

  function cellAt(event: PointerEvent): { x: number; y: number } | null {
    const box = grid.current?.getBoundingClientRect();
    if (!box) return null;
    return {
      x: ((event.clientX - box.left) / box.width) * room.w,
      y: ((event.clientY - box.top) / box.height) * room.h,
    };
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, index: number) {
    const cell = cellAt(event);
    if (!cell) return;
    setSelected(index);
    drag.current = { index, dx: cell.x - room.items[index].x, dy: cell.y - room.items[index].y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const held = drag.current;
    const cell = held ? cellAt(event) : null;
    if (!held || !cell) return;
    const x = Math.round(cell.x - held.dx);
    const y = Math.round(cell.y - held.dy);
    const item = room.items[held.index];
    if (item && (item.x !== x || item.y !== y)) changeItem(held.index, (each) => ({ ...each, x, y }));
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(planUrl(rooms, chosen).href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const houseLabel = (houseLevel: number) => houseNames[houseLevel] ?? t("level", { level: houseLevel });
  const houseSize = (house: (typeof HOUSES)[number]) =>
    house.measured ? `${house.rooms[0][0]} × ${house.rooms[0][1]}` : t("rooms", { count: house.rooms.length });

  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-fine font-bold sm:hidden">
        {t("house")}
        <Select value={level ?? ""} onChange={(event) => pickHouse(Number(event.target.value))}>
          {level === null && <option value="">{t("custom")}</option>}
          {HOUSES.map((house) => (
            <option key={house.level} value={house.level}>
              {houseLabel(house.level)} · {houseSize(house)}
            </option>
          ))}
        </Select>
      </label>
      <div className="hidden flex-wrap gap-1.5 sm:flex" role="group" aria-label={t("house")}>
        {HOUSES.map((house) => (
          <button
            key={house.level}
            type="button"
            aria-pressed={level === house.level}
            onClick={() => pickHouse(house.level)}
            className={chipClasses({ pressed: level === house.level, roomy: true })}
          >
            {houseLabel(house.level)}
            <span className="font-bold">{houseSize(house)}</span>
          </button>
        ))}
      </div>

      {rooms.length > 1 && (
        <Segmented
          legend={t("roomList")}
          value={String(roomIndex)}
          onChange={(next) => {
            setAt(Number(next));
            setSelected(null);
          }}
          options={rooms.map((each, index) => ({
            value: String(index),
            label: (
              <>
                {t("room", { number: index + 1 })}{" "}
                <span className="font-bold tabular-nums">{each.items.length}</span>
              </>
            ),
          }))}
          className="self-start"
        />
      )}

      <section aria-labelledby="room-options-title" className="rounded-ctl border-2 border-line">
        <div className="flex min-h-11 items-center gap-2 px-3.5 text-small">
          <h2 id="room-options-title" className="font-sans text-small font-extrabold">
            {t("roomOptions")}
          </h2>
          <span className="min-w-0 truncate text-muted">
            {room.w} × {room.h} {tAll("detail.tiles")}
          </span>
        </div>
        <div className="flex flex-col gap-3 border-t-2 border-line px-3.5 pt-3 pb-3.5">
          <div className="flex flex-wrap items-center gap-2 text-small">
            <span className="font-extrabold">{t("roomSize")}</span>
            <Select
              aria-label={t("width")}
              value={room.w}
              onChange={(event) =>
                changeRoom((current) => resize(current, Number(event.target.value), current.h, catalog))
              }
              className="w-20"
            >
              {SIDES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </Select>
            <span aria-hidden>×</span>
            <Select
              aria-label={t("depth")}
              value={room.h}
              onChange={(event) =>
                changeRoom((current) => resize(current, current.w, Number(event.target.value), catalog))
              }
              className="w-20"
            >
              {SIDES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </Select>
            <span className="text-muted">{tAll("detail.tiles")}</span>
          </div>
          {level !== null && level >= 4 && <p className="text-fine text-muted">{t("sizeNote")}</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            {(["floor", "wall"] as const).map((surface) => (
              <label key={surface} className="flex items-center gap-2 text-small">
                <span className="w-14 flex-none font-extrabold">{t(surface === "floor" ? "floor" : "walls")}</span>
                <Select
                  value={room[surface] ?? ""}
                  onChange={(event) => cover(surface, event.target.value)}
                  className="min-w-0 flex-1"
                >
                  <option value="">{t("plain")}</option>
                  {coverings[surface].map((piece) => (
                    <option key={piece.id} value={piece.id}>
                      {piece.name}
                    </option>
                  ))}
                </Select>
              </label>
            ))}
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:items-start lg:gap-6">
        <div
          ref={stage}
          className="flex min-w-0 scroll-mt-[calc(var(--spacing-header)+1rem)] flex-col gap-3"
        >
          {MODELS_URL && (
            <Segmented
              legend={tAll("voyage.viewLabel")}
              value={solid ? "solid" : "plan"}
              onChange={(next) => setSolid(next === "solid")}
              options={[
                { value: "plan" as const, label: t("viewPlan"), icon: Grid2x2 },
                { value: "solid" as const, label: tAll("detail.view3d"), icon: Box },
              ]}
              className="self-start"
            />
          )}

          <PlannerBackdropPicker value={backdrop} onChange={chooseBackdrop} />

          <div className={cn("mx-auto w-full max-w-[34rem]", !solid && "hidden")}>
            {solid && (
              <RoomStage
                room={scene}
                label={t("stageLabel")}
                onSelect={setSelected}
                onMove={(index, x, y) => changeItem(index, (item) => ({ ...item, x, y }))}
                className={cn("aspect-square rounded-ctl border-[3px] border-line-strong", backdropClass(backdrop))}
              />
            )}
          </div>

          <div
            className={cn(
              "mx-auto w-full max-w-[34rem] rounded-ctl border-[3px] border-line-strong p-3",
              backdropClass(backdrop),
              solid && "hidden",
            )}
          >
            <div
              ref={grid}
              role="group"
              tabIndex={-1}
              aria-label={t("gridLabel", { w: room.w, h: room.h })}
              aria-describedby={`${uid}-keys`}
              onPointerDown={(event) => {
                if (event.target === event.currentTarget) setSelected(null);
              }}
              className="relative w-full touch-none overflow-hidden rounded-ctl border-2 border-line-strong bg-paper select-none focus:outline-none"
              style={{
                aspectRatio: `${room.w} / ${room.h}`,
                backgroundImage:
                  "linear-gradient(to right, var(--line) 1px, transparent 1px), linear-gradient(to bottom, var(--line) 1px, transparent 1px)",
                backgroundSize: `${100 / room.w}% ${100 / room.h}%`,
              }}
            >
              {room.items.map((item, index) => {
                const piece = catalog.get(item.id);
                if (!piece) return null;
                const size = footprint(piece, item.turn);
                return (
                  <button
                    key={index}
                    type="button"
                    aria-label={piece.name}
                    aria-pressed={selected === index}
                    aria-describedby={`${uid}-keys`}
                    onPointerDown={(event) => startDrag(event, index)}
                    onPointerMove={moveDrag}
                    onPointerUp={() => {
                      drag.current = null;
                    }}
                    onPointerCancel={() => {
                      drag.current = null;
                    }}
                    onKeyDown={(event) => onPieceKey(event, index)}
                    onFocus={() => setSelected(index)}
                    className={cn(
                      "absolute flex cursor-grab touch-none items-center justify-center rounded-[10px] border-2 bg-lantern-wash p-[3%] active:cursor-grabbing",
                      selected === index
                        ? "z-lift border-action-press outline-[3px] outline-action"
                        : clashes.has(index)
                          ? "border-recipes-deep"
                          : "border-snow",
                    )}
                    style={{
                      left: `${(item.x / room.w) * 100}%`,
                      top: `${(item.y / room.h) * 100}%`,
                      width: `${(size.w / room.w) * 100}%`,
                      height: `${(size.h / room.h) * 100}%`,
                    }}
                  >
                    <SpecimenArt
                      source={{ id: `furniture.${piece.id}`, kind: "furniture", icon: piece.icon }}
                      className="pointer-events-none size-full"
                    />
                    <span
                      aria-hidden
                      className={cn(
                        "pointer-events-none absolute size-0 border-x-[5px] border-t-[6px] border-x-transparent border-t-line-strong",
                        FACING[item.turn],
                      )}
                    />
                  </button>
                );
              })}
              {room.items.length === 0 && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
                  <p className="max-w-[20rem] rounded-ctl border border-line-strong bg-paper px-4 py-2.5 text-center text-small font-bold shadow-[0_3px_8px_var(--edge)]">
                    {t("empty")}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="flex min-h-10 flex-wrap items-center gap-2">
            {active && activePiece ? (
              <>
                <span className="min-w-0 flex-1 truncate font-display text-lead font-extrabold">
                  {activePiece.name}
                  <span className="ml-2 font-sans text-fine font-bold text-muted">
                    {activePiece.w} × {activePiece.h}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={t("rotate")}
                  title={t("rotate")}
                  onClick={() => changeItem(selected!, (item) => ({ ...item, turn: nextTurn(item.turn) }))}
                  className={ICON_BUTTON}
                >
                  <RotateCw aria-hidden className="size-5" />
                </button>
                <button
                  type="button"
                  aria-label={t("duplicate")}
                  title={t("duplicate")}
                  onClick={() => add(activePiece)}
                  className={ICON_BUTTON}
                >
                  <Copy aria-hidden className="size-5" />
                </button>
                <Link
                  href={`/furniture/${encodeURIComponent(activePiece.slug)}`}
                  aria-label={t("viewPage")}
                  title={t("viewPage")}
                  className={ICON_BUTTON}
                >
                  <ExternalLink aria-hidden className="size-5" />
                </Link>
                <button
                  type="button"
                  aria-label={t("remove")}
                  title={t("remove")}
                  onClick={() => remove(selected!)}
                  className={ICON_BUTTON}
                >
                  <Trash2 aria-hidden className="size-5" />
                </button>
              </>
            ) : (
              <p className="text-small text-muted">{t(solid ? "hint3d" : "hint")}</p>
            )}
          </div>
          <p id={`${uid}-keys`} className={cn("text-fine text-muted max-lg:hidden", solid && "hidden")}>
            {t("keys")}
          </p>
          <p role="status" className="sr-only">
            {said}
          </p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-small">
            <span className="font-extrabold">{t("pieces", { count })}</span>
            {count > 0 && totals.unpriced === count && <span>{t("noneSold", { count })}</span>}
            {count > 0 && totals.unpriced < count && (
              <span>
                {t("cost", { price: format.number(totals.total) })}
                {totals.unpriced > 0 && (
                  <span className="text-muted"> {t("unpriced", { count: totals.unpriced })}</span>
                )}
              </span>
            )}
            {count > 0 && <span title={t("ratingNote")}>{t("rating", { score: format.number(rating) })}</span>}
            {clashes.size > 0 && (
              <span className="font-bold text-recipes-text">{t("overlap", { count: clashes.size })}</span>
            )}
            <span className="ml-auto flex gap-2">
              <Button
                variant="secondary"
                size="touch"
                disabled={room.items.length === 0}
                onClick={() => {
                  setSelected(null);
                  changeRoom((current) => ({ ...current, items: [] }));
                }}
              >
                {t("clearRoom")}
              </Button>
              <Button size="touch" disabled={count === 0} onClick={copyLink}>
                {copied ? <Check aria-hidden className="size-4" /> : <Link2 aria-hidden className="size-4" />}
                {copied ? t("copied") : t("copyLink")}
              </Button>
            </span>
          </div>

          {count > 0 && <p className="text-fine text-muted">{t("ratingNote")}</p>}
        </div>

        <section
          aria-labelledby={`${uid}-add`}
          className="flex min-w-0 flex-col gap-3 border-t border-line pt-4 *:shrink-0 lg:sticky lg:top-[calc(var(--spacing-header)+1rem)] lg:max-h-[calc(100dvh-var(--spacing-header)-2rem)] lg:overflow-y-auto lg:overscroll-contain lg:rounded-ctl lg:border-t-0 lg:bg-panel lg:p-3.5"
        >
          <LeafHeading id={`${uid}-add`} title={t("add")} className="mb-0" />
          <TextInput
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setShown(PAGE);
            }}
            placeholder={t("search")}
            aria-label={t("search")}
          />
          <ScrollFade className="-mx-3.5 overflow-x-auto px-3.5 [scrollbar-width:none] sm:mx-0 sm:overflow-visible sm:px-0">
            <div role="group" aria-label={t("categories")} className="flex w-max gap-1.5 sm:w-auto sm:flex-wrap">
              <button
                type="button"
                aria-pressed={category === null}
                onClick={() => {
                  setCategory(null);
                  setShown(PAGE);
                }}
                className={chipClasses({ pressed: category === null, touch: true })}
              >
                {t("all")}
              </button>
              {categories.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={category === key}
                  onClick={() => {
                    setCategory(key);
                    setShown(PAGE);
                  }}
                  className={chipClasses({ pressed: category === key, touch: true })}
                >
                  {tAll(`furnitureCategory.${key}`)}
                </button>
              ))}
            </div>
          </ScrollFade>
          {matches.length === 0 ? (
            <p className="text-small text-muted">{t("noMatches")}</p>
          ) : (
            <ul className="grid grid-cols-4 gap-1 text-center text-micro leading-[1.15] font-bold sm:grid-cols-6 lg:grid-cols-4">
              {matches.slice(0, shown).map((piece) => (
                <li key={piece.id} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => add(piece)}
                    className="flex h-full w-full cursor-pointer flex-col items-stretch gap-1 rounded-ctl border-2 border-transparent p-1 text-ink transition-colors duration-150 hover:border-line-strong"
                  >
                    <IconTile
                      entity={{
                        id: `furniture.${piece.id}`,
                        kind: "furniture",
                        icon: piece.icon,
                        ...(isCategory(piece.category) ? { category: piece.category } : {}),
                      }}
                      size="fill"
                    />
                    <span className="line-clamp-2 break-words">{piece.name}</span>
                    <span className="text-muted">
                      {piece.w} × {piece.h}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {matches.length > shown && (
            <Button variant="secondary" size="touch" className="self-start" onClick={() => setShown(shown + PAGE)}>
              {t("showMore", { count: Math.min(PAGE, matches.length - shown) })}
            </Button>
          )}
        </section>
      </div>

      <div
        role="status"
        className="fixed right-[5.25rem] bottom-[calc(var(--spacing-tabbar)+env(safe-area-inset-bottom)+1.75rem)] left-3 z-dock flex justify-start lg:hidden"
      >
        {added && (
          <div
            key={added.stamp}
            className="flex min-h-14 max-w-full items-center gap-2 rounded-ctl border-2 border-line-strong bg-paper py-1.5 pr-1.5 pl-4 shadow-[0_3px_8px_var(--edge)]"
          >
            <span className="min-w-0 truncate text-small font-bold">{t("added", { name: added.name })}</span>
            <Button size="compact" className="flex-none" onClick={showRoom}>
              {t("seeRoom")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
