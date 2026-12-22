"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { ScrollFade } from "./ScrollFade";
import { cn } from "@/lib/cn";

export interface ChoiceOption {
  key: string;
  label: string;
  icon: ReactNode;
  panel: ReactNode;
}

const TILE =
  "pick-tile flex h-22 w-full flex-col items-center justify-start gap-1 rounded-ctl px-1 pt-2.5 pb-1.5 text-center text-fine leading-tight font-bold transition-colors duration-150 focus-visible:outline-offset-[-3px]";

function readChoice(param: string, options: readonly ChoiceOption[]): string | null {
  const asked = new URLSearchParams(window.location.search).get(param);
  return options.some((option) => option.key === asked) ? asked : null;
}

export function ChoicePicker({
  anchor,
  param,
  prompt,
  idle,
  options,
  initial,
  after,
}: {
  anchor: string;
  param: string;
  prompt: string;
  idle: string;
  options: ChoiceOption[];
  initial: string | null;
  after?: ReactNode;
}) {
  const id = useId();
  const group = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<string | null>(options.some((option) => option.key === initial) ? initial : null);
  const shown = options.find((option) => option.key === picked);

  useEffect(() => {
    const scroller = group.current?.parentElement;
    const tile = group.current?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (!scroller || !tile) return;
    const box = scroller.getBoundingClientRect();
    const at = tile.getBoundingClientRect();
    scroller.scrollLeft += at.left - box.left - (box.width - at.width) / 2;
  }, []);

  useEffect(() => {
    const sync = () => setPicked(readChoice(param, options));
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [param, options]);

  const choose = (key: string) => {
    const next = picked === key ? null : key;
    setPicked(next);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set(param, next);
    else url.searchParams.delete(param);
    window.history.pushState(null, "", `${url.pathname}${url.search}${url.hash}`);
  };

  const onClick = (event: MouseEvent, key: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    choose(key);
  };

  const onKey = (event: KeyboardEvent<HTMLAnchorElement>, index: number) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (event.key === " ") {
      event.preventDefault();
      choose(options[index].key);
      return;
    }
    if (!step) return;
    event.preventDefault();
    const at = (index + step + options.length) % options.length;
    const tiles = group.current?.querySelectorAll<HTMLAnchorElement>("a");
    tiles?.[at]?.focus();
    setPicked(options[at].key);
    const url = new URL(window.location.href);
    url.searchParams.set(param, options[at].key);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  };

  const focusable = picked ? options.findIndex((option) => option.key === picked) : 0;

  return (
    <section id={anchor} aria-labelledby={`${id}-prompt`} className="scroll-mt-28">
      <h2 id={`${id}-prompt`} className="mb-2 font-display text-subhead font-extrabold">
        {prompt}
      </h2>
      <ScrollFade className="overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div ref={group} role="radiogroup" aria-labelledby={`${id}-prompt`} className="flex w-max min-w-full gap-2">
          {options.map((option, index) => {
            const on = option.key === picked;
            return (
              <div key={option.key} className="min-w-min flex-[1_0_4.75rem]">
                <a
                  role="radio"
                  aria-checked={on}
                  aria-controls={`${id}-answer`}
                  tabIndex={index === focusable ? 0 : -1}
                  href={on ? `?#${anchor}` : `?${param}=${option.key}#${anchor}`}
                  onClick={(event) => onClick(event, option.key)}
                  onKeyDown={(event) => onKey(event, index)}
                  className={cn(TILE, on ? "bg-pick text-pick-ink" : "bg-ground-deep text-ink hover:bg-peach")}
                >
                  {option.icon}
                  <span className="block">{option.label}</span>
                </a>
              </div>
            );
          })}
        </div>
      </ScrollFade>
      <div id={`${id}-answer`} aria-live="polite" className="mt-3">
        {shown ? shown.panel : <p className="text-small text-muted">{idle}</p>}
        {shown && after}
      </div>
    </section>
  );
}
