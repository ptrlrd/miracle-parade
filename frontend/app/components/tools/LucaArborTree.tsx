"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
} from "react";
import {
  Apple,
  Flag,
  Home,
  Leaf,
  LocateFixed,
  Maximize2,
  Minimize2,
  Sprout,
  Sun,
  Trees,
  Users,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { LeafHeading } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { trapTab } from "@/lib/focus-trap";
import type { ArborKind } from "@/lib/luca-arbor-view";

export interface TreeNode {
  level: number;
  name: string;
  kind: ArborKind;
}

export type NodeState = "done" | "planned" | "open";

const KIND_ICON: Record<ArborKind, LucideIcon> = {
  plots: Sprout,
  neighbors: Users,
  fruit: Apple,
  lucasprout: Leaf,
  ecology: Trees,
  meadow: Home,
  weather: Sun,
  other: Leaf,
};

const TOOL =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-ctl px-4 text-small leading-none font-extrabold whitespace-nowrap transition-colors duration-150";
const TOOL_OFF = "bg-raise text-ink hover:bg-peach active:bg-peach-deep";
const TOOL_ON = "bg-pick text-pick-ink";

const COLUMNS = 6;
const DRAG_PX = 5;

const STATE_CLASS: Record<NodeState, string> = {
  done: "border-pick bg-pick text-pick-ink",
  planned: "border-line-strong bg-note text-ink",
  open: "border-line-strong bg-paper text-ink hover:bg-panel",
};

function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

interface Edges {
  start: boolean;
  end: boolean;
  top: boolean;
  bottom: boolean;
}

export function LucaArborTree({
  headingId,
  nodes,
  stateOf,
  goal,
  nextLevel,
  selected,
  pan,
  onSelect,
  planNote,
}: {
  headingId: string;
  nodes: TreeNode[];
  stateOf: (level: number) => NodeState;
  goal: number | null;
  nextLevel: number;
  selected: number | null;
  pan: { level: number; n: number } | null;
  onSelect: (level: number) => void;
  planNote: boolean;
}) {
  const t = useTranslations("lucaArbor");
  const hydrated = useHydrated();
  const box = useRef<HTMLDivElement>(null);
  const section = useRef<HTMLElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const [fit, setFit] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [edges, setEdges] = useState<Edges>({ start: false, end: false, top: false, bottom: false });

  const measure = useCallback(() => {
    const element = box.current;
    if (!element) return;
    const next = {
      start: element.scrollLeft > 1,
      end: element.scrollLeft < element.scrollWidth - element.clientWidth - 1,
      top: element.scrollTop > 1,
      bottom: element.scrollTop < element.scrollHeight - element.clientHeight - 1,
    };
    setEdges((was) =>
      was.start === next.start && was.end === next.end && was.top === next.top && was.bottom === next.bottom
        ? was
        : next,
    );
  }, []);

  const reveal = useCallback((level: number, smooth: boolean) => {
    const element = box.current;
    const node = element?.querySelector<HTMLElement>(`[data-level="${level}"]`);
    if (!element || !node) return;
    const view = element.getBoundingClientRect();
    const rect = node.getBoundingClientRect();
    element.scrollTo({
      left: Math.max(0, rect.left - view.left + element.scrollLeft - (view.width - rect.width) / 2),
      top: Math.max(0, rect.top - view.top + element.scrollTop - (view.height - rect.height) / 2),
      behavior: smooth && !prefersReducedMotion() ? "smooth" : "auto",
    });
  }, []);

  useLayoutEffect(() => {
    if (hydrated) reveal(nextLevel, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  const panLevel = pan?.level;
  const panCount = pan?.n;
  useEffect(() => {
    if (panLevel !== undefined) reveal(panLevel, true);
  }, [panLevel, panCount, reveal]);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(element);
    if (element.firstElementChild) watcher.observe(element.firstElementChild);
    element.addEventListener("scroll", measure, { passive: true });
    return () => {
      watcher.disconnect();
      element.removeEventListener("scroll", measure);
    };
  }, [measure, fit, expanded]);

  useEffect(() => {
    if (!expanded) return;
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    const button = expandButton.current;
    return () => {
      root.style.overflow = overflow;
      button?.focus({ preventScroll: true });
    };
  }, [expanded]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || event.button !== 0 || !box.current) return;
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      left: box.current.scrollLeft,
      top: box.current.scrollTop,
      moved: false,
    };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    const element = box.current;
    if (!start || !element) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved && Math.hypot(dx, dy) < DRAG_PX) return;
    if (!start.moved) {
      start.moved = true;
      element.setPointerCapture(event.pointerId);
    }
    element.scrollLeft = start.left - dx;
    element.scrollTop = start.top - dy;
  };
  const endDrag = () => {
    const start = drag.current;
    drag.current = null;
    if (start?.moved) {
      const swallow = (event: Event) => event.stopPropagation();
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
    }
  };

  return (
    <section
      ref={section}
      aria-labelledby={headingId}
      role={expanded ? "dialog" : undefined}
      aria-modal={expanded ? true : undefined}
      onKeyDown={expanded ? (event) => trapTab(event, section.current) : undefined}
      className={cn(
        "flex min-w-0 flex-col gap-2",
        expanded && "fixed inset-0 z-full bg-ground p-3 sm:p-5",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <LeafHeading id={headingId} title={t("tree")} className="mb-0" />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={cn(TOOL, TOOL_OFF)} onClick={() => reveal(nextLevel, true)}>
            <LocateFixed aria-hidden className="size-4" />
            {t("jump")}
          </button>
          <button
            type="button"
            aria-pressed={fit}
            onClick={() => setFit((was) => !was)}
            className={cn(TOOL, fit ? TOOL_ON : TOOL_OFF)}
          >
            {fit ? <ZoomIn aria-hidden className="size-4" /> : <ZoomOut aria-hidden className="size-4" />}
            {t("fit")}
          </button>
          <button
            type="button"
            ref={expandButton}
            aria-expanded={expanded}
            onClick={() => setExpanded((was) => !was)}
            className={cn(TOOL, TOOL_OFF)}
          >
            {expanded ? <Minimize2 aria-hidden className="size-4" /> : <Maximize2 aria-hidden className="size-4" />}
            {expanded ? t("closeFull") : t("expand")}
          </button>
        </div>
      </div>
      <div className="relative min-h-0 flex-1">
        <div
          ref={box}
          tabIndex={0}
          role="region"
          aria-label={t("treeRegion")}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className={cn(
            "scroll-p-4 overflow-auto rounded-ctl border border-line-strong bg-paper p-3 [scrollbar-width:thin] [scrollbar-color:var(--line-strong)_transparent]",
            "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus",
            expanded ? "h-full" : "h-[55dvh] min-h-72 lg:h-[60dvh]",
          )}
        >
          <ol
            className={cn("grid w-max gap-2", fit && "w-full")}
            style={{
              gridTemplateColumns: fit
                ? "repeat(auto-fill, minmax(3rem, 1fr))"
                : `repeat(${COLUMNS}, 7.5rem)`,
            }}
          >
            {nodes.map((node, at) => {
              const state = stateOf(node.level);
              const Icon = KIND_ICON[node.kind];
              const isGoal = goal === node.level;
              const status = isGoal ? t("stateGoal") : t(state === "done" ? "stateDone" : state === "planned" ? "statePlanned" : "stateOpen");
              return (
                <li key={node.level} className="relative">
                  {!fit && at % COLUMNS !== 0 && (
                    <span aria-hidden className="absolute top-1/2 -left-2 h-0.5 w-2 bg-line-strong" />
                  )}
                  <button
                    type="button"
                    data-level={node.level}
                    aria-current={selected === node.level ? "true" : undefined}
                    aria-label={`${t("levelNamed", { level: node.level, name: node.name })}, ${status}`}
                    onClick={() => onSelect(node.level)}
                    className={cn(
                      "relative flex w-full cursor-pointer flex-col items-start justify-between gap-1 rounded-ctl border-2 text-left transition-colors duration-150",
                      "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus",
                      fit ? "min-h-12 items-center justify-center p-1" : "min-h-22 p-2",
                      STATE_CLASS[state],
                      selected === node.level && "outline-[3px] outline-offset-2 outline-focus",
                    )}
                  >
                    <span className={cn("flex w-full items-center gap-1 text-fine font-extrabold tabular-nums", fit && "justify-center")}>
                      <Icon aria-hidden className="size-4 flex-none" />
                      {node.level}
                      {isGoal && <Flag aria-hidden className="ml-auto size-3.5 flex-none" strokeWidth={3} />}
                    </span>
                    {!fit && (
                      <span className="line-clamp-2 w-full text-fine leading-tight font-bold">{node.name}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
        {edges.start && <span aria-hidden className="pointer-events-none absolute inset-y-px left-px w-8 rounded-l-ctl bg-linear-to-r from-paper to-transparent" />}
        {edges.end && <span aria-hidden className="pointer-events-none absolute inset-y-px right-px w-8 rounded-r-ctl bg-linear-to-l from-paper to-transparent" />}
        {edges.top && <span aria-hidden className="pointer-events-none absolute inset-x-px top-px h-8 rounded-t-ctl bg-linear-to-b from-paper to-transparent" />}
        {edges.bottom && <span aria-hidden className="pointer-events-none absolute inset-x-px bottom-px h-8 rounded-b-ctl bg-linear-to-t from-paper to-transparent" />}
      </div>
      {planNote && <p className="text-fine text-muted">{t("treePlanNote")}</p>}
    </section>
  );
}
