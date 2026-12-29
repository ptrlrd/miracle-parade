"use client";

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { useScrollEdges } from "@/app/components/ui/ScrollFade";
import { cn } from "@/lib/cn";

export interface TabItem<T extends string> {
  id: T;
  label: ReactNode;
  count?: number;
  dot?: string;
  title?: string;
}

const NEXT: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

export function RovingTabs<T extends string>({
  items,
  value,
  onChange,
  label,
  idPrefix,
  panelId,
  className,
  tabClassName,
  labelClassName = "min-w-0 truncate",
  dotClassName,
}: {
  items: readonly TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  idPrefix: string;
  panelId: string;
  className?: string;
  tabClassName: (selected: boolean) => string;
  labelClassName?: string;
  dotClassName?: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  const edges = useScrollEdges(list);
  const current = items.some((item) => item.id === value) ? value : items[0]?.id;
  useEffect(() => {
    const strip = list.current;
    const selected = strip?.querySelector<HTMLElement>("[aria-selected=true]");
    if (!strip || !selected || strip.scrollWidth <= strip.clientWidth) return;
    const offset = selected.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    strip.scrollLeft += offset - (strip.clientWidth - selected.offsetWidth) / 2;
  }, [value]);
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = items.findIndex((item) => item.id === current);
    let next = at;
    if (event.key in NEXT) next = (at + NEXT[event.key] + items.length) % items.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    else return;
    event.preventDefault();
    const target = items[next];
    onChange(target.id);
    const button = list.current?.querySelector<HTMLButtonElement>(`#${CSS.escape(`${idPrefix}-${target.id}`)}`);
    button?.focus();
    button?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  return (
    <div
      ref={list}
      {...edges}
      role="tablist"
      aria-label={label}
      onKeyDown={move}
      className={cn("scroll-fade", className)}
    >
      {items.map((item) => {
        const selected = item.id === current;
        return (
          <button
            key={item.id}
            id={`${idPrefix}-${item.id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={panelId}
            title={item.title}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.id)}
            className={tabClassName(selected)}
          >
            <span className={labelClassName}>{item.label}</span>
            {item.dot && (
              <span data-dot className={cn("size-2 flex-none rounded-full", selected ? "bg-pick-ink" : "bg-pick", dotClassName)}>
                <span className="sr-only">{item.dot}</span>
              </span>
            )}
            {item.count !== undefined && (
              <span className="ml-auto flex-none text-micro tabular-nums opacity-80">{item.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
