"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { keepBelowHeader } from "@/lib/keep-below-header";
import { FoundTag, StarsLine } from "@/app/components/found";
import { IconTile, Rarity, RuledList, RuledRow, Tag } from "@/app/components/ui";
import { applies, BrowseValueView } from "./BrowseValueView";
import type { PreviewHandlers } from "./preview-context";
import type { BrowseConfig, BrowseCard, BrowseLink } from "./types";

export { LinkPreviewContext, type PreviewHandlers } from "./preview-context";

const WIDTH = 320;
const GAP = 12;
const EDGE = 8;
const OPEN_DELAY = 350;
const SWITCH_DELAY = 90;

type ActivePreview =
  | { type: "item"; item: BrowseCard; style: CSSProperties }
  | { type: "link"; link: BrowseLink; style: CSSProperties };

function previewsEnabled(): boolean {
  return window.matchMedia("(hover: hover) and (pointer: fine) and (min-width: 1024px)").matches;
}

function place(rect: DOMRect): CSSProperties {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const lowerHalf = rect.top + rect.height / 2 > vh / 2;
  let left = rect.right + GAP;
  if (left + WIDTH > vw - EDGE) left = rect.left - GAP - WIDTH;
  if (left < EDGE) {
    left = Math.min(Math.max(rect.left, EDGE), vw - WIDTH - EDGE);
    return lowerHalf ? { left, bottom: vh - rect.top + GAP } : { left, top: rect.bottom + GAP };
  }
  return lowerHalf
    ? { left, bottom: Math.max(EDGE, vh - rect.bottom) }
    : { left, top: Math.max(EDGE, rect.top) };
}

const LINK_HEIGHT = 190;

function placeUnder(rect: DOMRect): CSSProperties {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const left = Math.max(EDGE, Math.min(rect.left, vw - WIDTH - EDGE));
  return rect.bottom + EDGE + LINK_HEIGHT > vh - EDGE
    ? { left, bottom: vh - rect.top + EDGE }
    : { left, top: rect.bottom + EDGE };
}

function anchorOf(element: HTMLElement): HTMLElement {
  return element.closest<HTMLElement>("[data-preview-anchor]") ?? element;
}

export function useHoverPreview({ previewItems }: { previewItems: boolean }) {
  const [active, setActive] = useState<ActivePreview | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isOpen = active !== null;

  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const hide = useCallback(() => {
    cancel();
    setActive(null);
  }, [cancel]);

  useEffect(() => cancel, [cancel]);

  useEffect(() => {
    if (!isOpen) return;
    window.addEventListener("scroll", hide, { capture: true, passive: true });
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, { capture: true });
      window.removeEventListener("resize", hide);
    };
  }, [isOpen, hide]);

  const openAfterDelay = useCallback(
    (preview: () => ActivePreview) => {
      cancel();
      timer.current = setTimeout(() => setActive(preview()), isOpen ? SWITCH_DELAY : OPEN_DELAY);
    },
    [cancel, isOpen],
  );

  const handlersFor = useCallback(
    (item: BrowseCard): PreviewHandlers => ({
      onPointerEnter(event) {
        if (!previewItems || event.pointerType !== "mouse" || !previewsEnabled()) return;
        const anchor = anchorOf(event.currentTarget);
        openAfterDelay(() => ({ type: "item", item, style: place(anchor.getBoundingClientRect()) }));
      },
      onPointerLeave: hide,
      onFocus(event) {
        if (!previewItems || !previewsEnabled()) return;
        if (!event.target.matches("a[data-browse-main]:focus-visible")) return;
        cancel();
        setActive({
          type: "item",
          item,
          style: place(anchorOf(event.currentTarget).getBoundingClientRect()),
        });
      },
      onBlur: hide,
    }),
    [cancel, hide, openAfterDelay, previewItems],
  );

  const linkHandlersFor = useCallback(
    (link: BrowseLink): PreviewHandlers => ({
      onPointerEnter(event) {
        if (event.pointerType !== "mouse" || !previewsEnabled()) return;
        const anchor = event.currentTarget;
        openAfterDelay(() => ({ type: "link", link, style: placeUnder(anchor.getBoundingClientRect()) }));
      },
      onPointerLeave: hide,
      onFocus(event) {
        if (!previewsEnabled() || !event.target.matches(":focus-visible")) return;
        cancel();
        setActive({ type: "link", link, style: placeUnder(event.currentTarget.getBoundingClientRect()) });
      },
      onBlur: hide,
    }),
    [cancel, hide, openAfterDelay],
  );

  return { active, handlersFor, linkHandlersFor };
}

export function HoverPreview({
  active,
  config,
}: {
  active: ActivePreview | null;
  config: BrowseConfig;
}) {
  if (!active) return null;
  const frame =
    "on-sheet pointer-events-none fixed z-float rounded-panel border-4 border-sheet-border bg-sheet p-3.5 opacity-100 shadow-pop transition-opacity duration-150 starting:opacity-0";
  if (active.type === "link") {
    const { link, style } = active;
    return (
      <div key={link.label} ref={keepBelowHeader} aria-hidden style={{ ...style, width: WIDTH }} className={frame}>
        <div className="flex items-start gap-3">
          <IconTile entity={link.art} />
          <div className="min-w-0 flex-1">
            <p className="font-display text-subhead leading-tight font-extrabold text-ink">{link.label}</p>
            <div className="mt-1.5">
              <Tag>{link.kindLabel}</Tag>
            </div>
          </div>
        </div>
        {link.description && (
          <p className="mt-3 line-clamp-4 text-small">{link.description}</p>
        )}
      </div>
    );
  }
  const { item, style } = active;
  const tags = config.preview.tags.filter((key) => applies(item.fields[key]));
  const facts = config.preview.facts.filter((key) => applies(item.fields[key]));
  return (
    <div key={item.id} ref={keepBelowHeader} aria-hidden style={{ ...style, width: WIDTH }} className={frame}>
      <div className="flex items-start gap-3">
        <IconTile entity={item.art} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="font-display text-subhead leading-tight font-extrabold text-ink">{item.name}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-fine text-muted tabular-nums">
            {item.rarity !== undefined && <Rarity rarity={item.rarity} />}
            {tags.map((key) => (
              <BrowseValueView key={key} value={item.fields[key]} variant="card" />
            ))}
            <FoundTag id={item.id} kind={item.kind} />
            {item.kind === "critter" && <StarsLine id={item.id} />}
          </div>
        </div>
      </div>
      {item.description && (
        <p className="mt-3 line-clamp-3 text-small">{item.description}</p>
      )}
      {facts.length > 0 && (
        <RuledList className="mt-3 text-small">
          {facts.map((key) => (
            <RuledRow key={key} label={config.labels[key]}>
              <BrowseValueView value={item.fields[key]} variant="card" />
            </RuledRow>
          ))}
        </RuledList>
      )}
    </div>
  );
}
