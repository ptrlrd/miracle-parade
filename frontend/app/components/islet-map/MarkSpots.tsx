"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Modal from "@/app/components/shell/Modal";
import { Button, Select, buttonClasses, chipClasses, iconButtonClasses } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { ApiError, editorApi, signInHref, type IsletChoice } from "@/lib/editor-api";
import { countOf, isInside, moved, positionOf, shareOf, turnedSize, worldAt, type Share } from "@/lib/islet-map";
import {
  countSpots,
  hasNear,
  markerOf,
  newSpotId,
  sameMark,
  withMark,
  withWaiting,
  type MarkChange,
} from "@/lib/islet-marks";
import { localize } from "@/lib/localize";
import { CDN_URL } from "@/lib/site";
import { SPOT_TYPES, SPOTS_MAX, type IsletMarker, type IsletSpot, type SpotType } from "@/types/game-data";
import { loadIslet, type Loaded } from "./load-islet";
import { MapArt } from "./MapArt";
import { markQueue } from "./mark-link";
import { MARK_HASH, type MarkOutcome } from "./mark-hash";
import { MarkDetails, MarkFields } from "./MarkFields";
import { SpotSymbol } from "./symbols";
import { useSpace, useVisibleHeight } from "./use-space";

const FINE_STEP = 0.25;
const COARSE_STEP = 1;
const REACH = 20;
const LARGEST_SCALE = 3;
const TALLEST = 720;
const EDGE = 12;
const FULL_TURN = 360;
const KEYBOARD_ROOM = 520;

interface Draft {
  id: string;
  marker: IsletMarker;
  saved: IsletSpot | null;
}

type Notice =
  | { kind: "tap" | "outside" | "full" | "last" | "undone" | "undoRefused" | "undoFailed" | "tapNew" }
  | { kind: "directionSaved" | "directionFailed" | "held" }
  | { kind: "change"; key: string; type: SpotType; gone: boolean };

type Next = { kind: "close" } | { kind: "go"; id: string } | { kind: "tap"; share: Share };

const TAP: Notice = { kind: "tap" };
const CAN_UNDO: ReadonlySet<Notice["kind"]> = new Set(["tap", "change", "undone", "last"]);

const LINK_LIKE = cn(buttonClasses({ variant: "quiet", size: "sm" }), "min-h-11 px-2 underline underline-offset-4");

function Word({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={LINK_LIKE}>
      {children}
    </button>
  );
}

function Act({
  ready,
  run,
  main = false,
  children,
}: {
  ready: boolean;
  run: () => void;
  main?: boolean;
  children: ReactNode;
}) {
  return (
    <Button
      variant={main ? "primary" : "secondary"}
      size="compact"
      aria-disabled={!ready}
      onClick={() => {
        if (ready) run();
      }}
      className={cn(
        "min-w-0 px-3 leading-tight whitespace-normal aria-disabled:cursor-not-allowed aria-disabled:opacity-55",
        main && "flex-1",
      )}
    >
      {children}
    </Button>
  );
}

function readAhead(id: string): Promise<Loaded> {
  const islet = loadIslet(id);
  islet.then(
    ({ map }) => {
      const theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
      new Image().src = `${CDN_URL}/${map.art[theme]}`;
    },
    () => {},
  );
  return islet;
}

export default function MarkSpots({
  start,
  onClose,
}: {
  start: string;
  onClose: (result: Promise<MarkOutcome>) => void;
}) {
  const t = useTranslations("isletMap.mark");
  const tp = useTranslations("isletMap.position");
  const locale = useLocale() as Locale;
  const queue = markQueue();
  const { waiting, trouble, stored } = useSyncExternalStore(queue.watch, queue.current, queue.current);
  const [leftover, setLeftover] = useState(() => queue.current().waiting.length > 0);
  const [choices, setChoices] = useState<IsletChoice[]>([]);
  const [current, setCurrent] = useState(start);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [picture, setPicture] = useState<"loading" | "ready" | "failed">("loading");
  const [pictureTry, setPictureTry] = useState(0);
  const [type, setType] = useState<SpotType>("star");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notice, setNotice] = useState<Notice>(TAP);
  const [moving, setMoving] = useState(false);
  const [more, setMore] = useState(false);
  const [asking, setAsking] = useState<Next | null>(null);
  const [done, setDone] = useState<readonly MarkChange[]>([]);
  const [typing, setTyping] = useState(false);
  const { setBox, space } = useSpace();
  const view = useVisibleHeight();
  const stage = useRef<HTMLDivElement>(null);
  const ahead = useRef(new Map<string, Promise<Loaded>>());
  const savedAny = useRef(false);

  const ready = loaded?.id === current ? loaded : null;
  const degrees = ready?.up.degrees ?? 0;
  const dirty = draft !== null && (!draft.saved || draft.saved.held === true || !sameMark(draft.marker, draft.saved));
  const nextId = choices[choices.findIndex((choice) => choice.id === current) + 1]?.id ?? null;

  useEffect(() => {
    let live = true;
    editorApi.isletMaps().then(
      (list) => live && setChoices(list),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  useEffect(() => {
    let live = true;
    const early = attempt === 0 ? ahead.current.get(current) : undefined;
    ahead.current.delete(current);
    (early ?? loadIslet(current)).then(
      (islet) => {
        if (!live) return;
        setLoaded({ ...islet, spots: withWaiting(islet.spots, islet.id, queue.current().waiting) });
      },
      () => {
        if (live) setLoadFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [current, attempt, queue]);

  const isReady = ready !== null;
  useEffect(() => {
    if (!isReady || !nextId || ahead.current.has(nextId)) return;
    const islet = readAhead(nextId);
    ahead.current.set(nextId, islet);
    islet.catch(() => ahead.current.delete(nextId));
  }, [isReady, nextId]);

  useEffect(() => {
    if (stored || waiting.length === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [stored, waiting.length]);

  useEffect(() => {
    if (trouble !== "signedOut") return;
    const back = () => {
      if (document.visibilityState === "visible") void queue.flush();
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
    };
  }, [trouble, queue]);

  let drawing: { width: number; height: number; unit: number } | null = null;
  if (ready && space.width > 0) {
    const { w, h } = turnedSize(ready.map, degrees);
    const scale = Math.min(
      LARGEST_SCALE,
      Math.max(1, space.width - EDGE * 2) / w,
      Math.max(1, Math.min(TALLEST, space.height) - EDGE * 2) / h,
    );
    drawing = { width: w * scale, height: h * scale, unit: scale * ready.map.pixelsPerUnit };
  }

  function applyLocally(islet: string, id: string, marker: IsletMarker | IsletSpot | null) {
    setLoaded((now) => (now?.id === islet ? { ...now, spots: withMark(now.spots, id, marker) } : now));
  }

  function recount(islet: string, from: SpotType | null, to: SpotType | null) {
    const by = (each: SpotType) => Number(to === each) - Number(from === each);
    setChoices((list) =>
      list.map((choice) =>
        choice.id === islet
          ? { ...choice, stars: choice.stars + by("star"), chests: choice.chests + by("chest") }
          : choice,
      ),
    );
  }

  function record(id: string, marker: IsletMarker | null, before: IsletSpot | null): Notice {
    const spotType = (marker ?? before)?.type ?? type;
    const change: MarkChange = { key: `${id}-${crypto.randomUUID()}`, islet: current, id, type: spotType, marker, before };
    const sending: Notice = { kind: "change", key: change.key, type: spotType, gone: marker === null };
    applyLocally(current, id, marker);
    recount(current, before?.type ?? null, marker?.type ?? null);
    setDone((all) => [...all, change]);
    setNotice(sending);
    setLeftover(false);
    savedAny.current = true;
    void queue.add(change);
    return sending;
  }

  function open(id: string, note: Notice = TAP) {
    setCurrent(id);
    setLoadFailed(false);
    setAttempt(0);
    setPicture("loading");
    setPictureTry(0);
    setType("star");
    setDraft(null);
    setMoving(false);
    setNotice(note);
  }

  function go(id: string | null) {
    if (id === null) {
      if (choices.length > 0) setNotice({ kind: "last" });
      else setAttempt((n) => n + 1);
    } else if (dirty) {
      setAsking({ kind: "go", id });
    } else {
      open(id);
    }
  }

  function save(): Notice {
    if (!draft) return TAP;
    setDraft(null);
    setMoving(false);
    setType(draft.marker.type);
    if (dirty) return record(draft.id, markerOf(draft.marker), draft.saved);
    setNotice(TAP);
    return TAP;
  }

  function saveAndGo() {
    const sending = save();
    if (nextId === null) setNotice({ kind: "last" });
    else open(nextId, sending);
  }

  function clear(): Notice {
    setDraft(null);
    setMoving(false);
    setNotice(TAP);
    return TAP;
  }

  function remove() {
    if (!draft?.saved) return;
    setDraft(null);
    setMoving(false);
    record(draft.id, null, draft.saved);
  }

  function startMoving() {
    setMoving(true);
    setNotice({ kind: "tapNew" });
  }

  function finish() {
    const saved = savedAny.current;
    onClose(
      (saved ? queue.flush() : Promise.resolve()).then(() => ({
        saved,
        waiting: saved ? countSpots(queue.current().waiting) : 0,
      })),
    );
  }

  function close() {
    if (dirty) setAsking({ kind: "close" });
    else finish();
  }

  function carryOn(next: Next, note: Notice) {
    setAsking(null);
    if (next.kind === "close") finish();
    else if (next.kind === "go") open(next.id, note);
    else place(next.share, null);
  }

  async function undo() {
    const last = done.at(-1);
    if (!last) return;
    setDone((all) => all.slice(0, -1));
    setDraft(null);
    setMoving(false);
    if (queue.isWaiting(last.key) && trouble === null) await queue.flush();
    if (queue.isWaiting(last.key)) {
      queue.drop(last.key);
    } else {
      const revision = queue.revisionOf(last.key);
      try {
        if (!revision) throw new Error("no revision");
        await editorApi.revert(revision, "");
      } catch (error) {
        const refused = error instanceof ApiError && error.status === 409;
        if (!refused) setDone((all) => [...all, last]);
        setNotice({ kind: refused ? "undoRefused" : "undoFailed" });
        return;
      }
    }
    applyLocally(last.islet, last.id, last.before);
    recount(last.islet, last.marker?.type ?? null, last.before?.type ?? null);
    if (last.islet === current) setNotice({ kind: "undone" });
    else open(last.islet, { kind: "undone" });
  }

  function pick(spot: IsletSpot) {
    setDraft({ id: spot.id, marker: markerOf(spot), saved: spot });
    setType(spot.type);
    setMoving(false);
    setNotice(spot.held ? { kind: "held" } : TAP);
    stage.current?.focus({ preventScroll: true });
  }

  function spotAt(share: Share): IsletSpot | null {
    if (!ready || !drawing) return null;
    const { width, height } = drawing;
    const away = (spot: IsletSpot) => {
      const at = shareOf(ready.map, degrees, spot);
      return Math.hypot((at.left - share.left) * width, (at.top - share.top) * height);
    };
    const [closest] = [...ready.spots].sort((a, b) => away(a) - away(b));
    return closest && away(closest) <= REACH ? closest : null;
  }

  function place(share: Share, now: Draft | null) {
    if (!ready) return;
    const spot = worldAt(ready.map, degrees, share);
    if (!isInside(ready.map, spot)) {
      setNotice({ kind: "outside" });
      return;
    }
    if (now) {
      setDraft({ ...now, marker: { ...now.marker, ...spot } });
      setMoving(false);
      setNotice(TAP);
      return;
    }
    const hit = spotAt(share);
    if (hit) {
      pick(hit);
    } else if (ready.spots.length >= SPOTS_MAX) {
      setNotice({ kind: "full" });
    } else {
      setDraft({ id: newSpotId(), marker: { type, ...spot, sure: true }, saved: null });
      setNotice(TAP);
    }
  }

  function tap(event: MouseEvent<HTMLElement>) {
    const box = stage.current?.getBoundingClientRect();
    if (!box || picture !== "ready") return;
    const share = { left: (event.clientX - box.left) / box.width, top: (event.clientY - box.top) / box.height };
    if (share.left < 0 || share.left > 1 || share.top < 0 || share.top > 1) setNotice({ kind: "outside" });
    else if (draft && (!draft.saved || moving)) place(share, draft);
    else if (dirty) setAsking({ kind: "tap", share });
    else place(share, null);
  }

  function nudge(right: number, down: number) {
    if (!ready) return;
    const { map } = ready;
    setDraft((now) =>
      now ? { ...now, marker: { ...now.marker, ...moved(map, degrees, now.marker, right, down) } } : now,
    );
    if (notice.kind === "tapNew" || notice.kind === "outside") setNotice(TAP);
  }

  function chooseType(next: SpotType) {
    setType(next);
    setDraft((now) => (now ? { ...now, marker: { ...now.marker, type: next } } : now));
  }

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      void undo();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = event.shiftKey ? COARSE_STEP : FINE_STEP;
    const arrows: Record<string, [number, number]> = {
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
    };
    const arrow = arrows[event.key];
    const wanted = SPOT_TYPES[Number(event.key) - 1];
    if (arrow) nudge(...arrow);
    else if (wanted) chooseType(wanted);
    else if (event.key === "Delete" || event.key === "Backspace") {
      if (draft?.saved) remove();
      else clear();
    } else if (event.key === "Enter" && event.target === event.currentTarget) {
      if (draft) save();
      else if (picture === "ready") place({ left: 0.5, top: 0.5 }, null);
    } else return;
    event.preventDefault();
  }

  async function saveDirection() {
    if (!ready) return;
    try {
      await editorApi.submitEdit(ready.id, { override: { mapUp: ready.up } });
      savedAny.current = true;
      setNotice({ kind: "directionSaved" });
    } catch (error) {
      const same = error instanceof ApiError && error.message === "The edit changes nothing.";
      setNotice({ kind: same ? "directionSaved" : "directionFailed" });
    }
  }

  const pictureLoaded = useCallback(() => setPicture("ready"), []);
  const pictureLost = useCallback(() => setPicture("failed"), []);
  const again = pictureTry > 0 ? `?try=${pictureTry}` : "";
  const art = ready && {
    light: `${CDN_URL}/${ready.map.art.light}${again}`,
    dark: `${CDN_URL}/${ready.map.art.dark}${again}`,
  };
  const name = localize(ready?.name ?? choices.find((choice) => choice.id === current)?.name, locale);
  const at = ready && draft ? shareOf(ready.map, degrees, draft.marker) : null;
  const cramped = typing && view !== null && view.height < KEYBOARD_ROOM;

  function savedLabel(spot: IsletSpot): string {
    if (!ready) return "";
    const label = t("savedSpot", { type: t(`type.${spot.type}`), place: tp(positionOf(ready.map, degrees, spot)) });
    return spot.spoiler ? `${label} · ${t("spoiler")}` : label;
  }

  function saveLeftover() {
    setLeftover(false);
    savedAny.current = true;
    void queue.flush();
  }

  function dropLeftover() {
    queue.clear();
    setLeftover(false);
    setAttempt((n) => n + 1);
  }

  function troubleLine(kept: number): { text: string; actions?: ReactNode } | null {
    if (kept === 0) return null;
    if (leftover) {
      return {
        text: t("leftover", { count: kept }),
        actions: (
          <>
            <Word onClick={saveLeftover}>{t("saveThem")}</Word>
            <Word onClick={dropLeftover}>{t("throwAway")}</Word>
          </>
        ),
      };
    }
    const retry = <Word onClick={() => void queue.flush()}>{t("retry")}</Word>;
    if (trouble === null) return null;
    if (trouble === "slow") return { text: t("slow") };
    if (trouble === "signedOut") {
      const back = `${window.location.pathname}${window.location.search}${MARK_HASH}`;
      return {
        text: t("signedOut"),
        actions: (
          <a href={signInHref(back)} className={LINK_LIKE}>
            {t("signIn")}
          </a>
        ),
      };
    }
    if (!stored) return { text: t("noStorage"), actions: retry };
    return { text: trouble === "failed" ? t("failed", { count: kept }) : t(trouble), actions: retry };
  }

  function noticeLine(): { text: string; actions?: ReactNode } {
    const undoable = done.length > 0 && !draft && CAN_UNDO.has(notice.kind);
    const actions = undoable ? <Word onClick={() => void undo()}>{t("undo")}</Word> : undefined;
    switch (notice.kind) {
      case "change": {
        const arrived = waiting.every((change) => change.key !== notice.key);
        return { text: arrived ? t(notice.gone ? "deleted" : "saved", { type: notice.type }) : t("saving"), actions };
      }
      case "tap":
        if (draft && dirty) {
          const near = ready !== null && hasNear(ready.spots, draft.id, draft.marker);
          return { text: near ? t("near", { type: draft.marker.type }) : t("unsaved") };
        }
        if (draft?.saved) return { text: savedLabel(draft.saved) };
        return { text: stored ? t("tap", { type }) : t("noStorage"), actions };
      default:
        return { text: t(notice.kind), actions };
    }
  }

  const status: { text: string; actions?: ReactNode } = asking
    ? {
        text: t("unsavedQuestion"),
        actions: (
          <>
            <Word onClick={() => carryOn(asking, save())}>{t("saveIt")}</Word>
            <Word onClick={() => carryOn(asking, clear())}>{t("leaveOut")}</Word>
          </>
        ),
      }
    : (troubleLine(countSpots(waiting)) ?? noticeLine());

  const edit = (change: Partial<IsletMarker>) =>
    setDraft((now) => (now ? { ...now, marker: { ...now.marker, ...change } } : now));

  return (
    <Modal onClose={close} label={t("open")} scrim="bg-ground">
      <div
        style={view ? { height: view.height, transform: `translateY(${view.top}px)` } : undefined}
        className="on-ground flex h-full w-full flex-col overflow-y-auto bg-ground text-ink"
      >
        <div className="flex h-12 flex-none items-center gap-1.5 border-b border-line px-2">
          <Button variant="quiet" size="compact" onClick={close} className="px-3">
            {t("done")}
          </Button>
          <Select
            compact
            aria-label={t("islet")}
            value={current}
            onChange={(event) => go(event.target.value)}
            className="flex-1 lg:max-w-md"
          >
            {choices.length === 0 && <option value={current}>{name}</option>}
            {choices.map((choice) => (
              <option key={choice.id} value={choice.id}>
                {t("option", {
                  name: localize(choice.name, locale),
                  stars: choice.id === current && ready ? countOf(ready.spots, "star") : choice.stars,
                  chests: choice.id === current && ready ? countOf(ready.spots, "chest") : choice.chests,
                })}
              </option>
            ))}
          </Select>
          <button
            type="button"
            aria-label={t("next")}
            onClick={() => go(nextId)}
            className={cn(iconButtonClasses(), "touch-manipulation")}
          >
            <ChevronRight aria-hidden className="size-5" strokeWidth={2.4} />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_22.5rem]">
          <div className={cn("flex min-h-[15.75rem] min-w-0 flex-1 flex-col", cramped && "hidden")}>
            <div
              role="group"
              aria-label={t("types")}
              className="grid h-13 flex-none grid-cols-4 items-center gap-1.5 px-2 lg:flex"
            >
              {SPOT_TYPES.map((each) => (
                <button
                  key={each}
                  type="button"
                  aria-pressed={type === each}
                  onClick={() => chooseType(each)}
                  className={cn(
                    chipClasses({ pressed: type === each, roomy: true }),
                    "min-w-0 justify-center px-1 lg:px-5",
                  )}
                >
                  {t(`type.${each}`)}
                </button>
              ))}
            </div>
            <div
              ref={setBox}
              onClick={tap}
              className="relative flex min-h-0 flex-1 touch-manipulation items-center justify-center overflow-hidden"
            >
              {loadFailed && !ready ? (
                <p role="alert" className="flex flex-wrap items-center justify-center gap-2 px-4 font-bold">
                  {t("isletFailed")}
                  <Button
                    variant="secondary"
                    size="compact"
                    onClick={() => {
                      setLoadFailed(false);
                      setAttempt((n) => n + 1);
                    }}
                  >
                    {t("retry")}
                  </Button>
                </p>
              ) : !ready || !art || !drawing ? (
                <p role="status" className="text-small text-muted">
                  {t("loading")}
                </p>
              ) : (
                <>
                  <div
                    ref={stage}
                    role="group"
                    tabIndex={0}
                    aria-label={t("map", { name })}
                    data-mark-map
                    onKeyDown={onKey}
                    style={{ width: drawing.width, height: drawing.height }}
                    className={cn(
                      "relative flex-none cursor-crosshair rounded-ctl",
                      picture === "failed" && "invisible",
                    )}
                  >
                    <MapArt
                      key={`${current}-${pictureTry}`}
                      size={ready.map.size}
                      art={art}
                      degrees={degrees}
                      alt=""
                      onLoad={pictureLoaded}
                      onFail={pictureLost}
                    />
                    {ready.spots
                      .filter((spot) => spot.id !== draft?.id)
                      .map((spot) => {
                        const seat = shareOf(ready.map, degrees, spot);
                        return (
                          <button
                            key={spot.id}
                            type="button"
                            data-saved={spot.id}
                            aria-label={savedLabel(spot)}
                            disabled={dirty}
                            onClick={(event) => {
                              if (event.detail > 0) return;
                              event.stopPropagation();
                              pick(spot);
                            }}
                            style={{ left: `${seat.left * 100}%`, top: `${seat.top * 100}%` }}
                            className={cn(
                              "absolute size-11 -translate-1/2 cursor-pointer rounded-full disabled:pointer-events-none",
                              spot.held && "opacity-60",
                            )}
                          >
                            <SpotSymbol type={spot.type} sure={spot.sure} />
                          </button>
                        );
                      })}
                    {draft && at && (
                      <span
                        aria-hidden
                        data-draft
                        style={{ left: `${at.left * 100}%`, top: `${at.top * 100}%` }}
                        className="pointer-events-none absolute -translate-1/2"
                      >
                        <SpotSymbol type={draft.marker.type} sure={draft.marker.sure} selected />
                      </span>
                    )}
                  </div>
                  {picture === "failed" && (
                    <p role="alert" className="absolute flex flex-wrap items-center justify-center gap-2 px-4 font-bold">
                      {t("pictureFailed")}
                      <Button
                        variant="secondary"
                        size="compact"
                        onClick={() => {
                          setPicture("loading");
                          setPictureTry((n) => n + 1);
                        }}
                      >
                        {t("retry")}
                      </Button>
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
          <div className="flex flex-none flex-col gap-2 border-t border-line bg-ground px-3 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:overflow-y-auto lg:border-t-0 lg:border-l lg:p-4">
            <div
              role="status"
              data-mark-status
              className="flex h-13 flex-none items-center justify-between gap-2 lg:h-16"
            >
              <span className="min-w-0 text-fine leading-tight font-bold sm:text-small sm:leading-tight">
                {status.text}
              </span>
              <span className="flex flex-none items-center max-sm:text-fine">{status.actions}</span>
            </div>
            <MarkFields
              marker={draft?.marker ?? null}
              at={at}
              drawing={drawing}
              picture={
                ready && art ? (
                  <MapArt
                    key={`${current}-${pictureTry}`}
                    size={ready.map.size}
                    art={art}
                    degrees={degrees}
                    alt=""
                  />
                ) : null
              }
              more={more}
              onMore={setMore}
              onNudge={nudge}
              step={FINE_STEP}
              onEdit={edit}
              onTyping={setTyping}
            >
              <MarkDetails
                marker={draft?.marker ?? null}
                oneTier={ready?.oneTier ?? false}
                up={ready?.up ?? null}
                onEdit={edit}
                onTurn={(by) =>
                  setLoaded((now) =>
                    now ? { ...now, up: { ...now.up, degrees: (now.up.degrees + by + FULL_TURN) % FULL_TURN } } : now,
                  )
                }
                onMatches={(confirmed) =>
                  setLoaded((now) => (now ? { ...now, up: { ...now.up, confirmed } } : now))
                }
                onSaveDirection={() => void saveDirection()}
              />
            </MarkFields>
            <div className="flex flex-none gap-2">
              {draft?.saved ? (
                <>
                  <Act ready run={remove}>
                    {t("delete")}
                  </Act>
                  <Act ready run={startMoving}>
                    {t("move")}
                  </Act>
                  <Act ready main run={save}>
                    {t("saveChanges")}
                  </Act>
                </>
              ) : (
                <>
                  <Act ready={draft !== null} run={clear}>
                    {t("clear")}
                  </Act>
                  <Act ready={draft !== null} main run={save}>
                    {t("save")}
                  </Act>
                  <Act ready={draft !== null} run={saveAndGo}>
                    {t("saveNext")}
                  </Act>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
