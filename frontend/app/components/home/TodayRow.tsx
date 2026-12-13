"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

const CARD = "[data-today-card]";

function visibleCards(row: HTMLElement): HTMLElement[] {
  return [...row.querySelectorAll<HTMLElement>(CARD)].filter((card) => card.offsetParent !== null);
}

export function TodayRow({ cards, children }: { cards: number; children: ReactNode }) {
  const t = useTranslations("home");
  const row = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  const [count, setCount] = useState(cards);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const measure = () => {
      const cards = visibleCards(el);
      setCount(cards.length);
      const start = el.getBoundingClientRect().left;
      let nearest = 0;
      let best = Infinity;
      cards.forEach((card, at) => {
        const gap = Math.abs(card.getBoundingClientRect().left - start);
        if (gap < best) {
          best = gap;
          nearest = at;
        }
      });
      if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 2) nearest = cards.length - 1;
      setCurrent(nearest);
    };
    const touch = () => {
      touched.current = true;
    };
    const settle = () => {
      if (!touched.current && el.scrollLeft !== 0) el.scrollLeft = 0;
      measure();
    };
    const resized = new ResizeObserver(settle);
    for (const card of el.querySelectorAll<HTMLElement>(CARD)) resized.observe(card);
    settle();
    el.addEventListener("scroll", settle, { passive: true });
    el.addEventListener("pointerdown", touch, { passive: true });
    el.addEventListener("touchstart", touch, { passive: true });
    el.addEventListener("wheel", touch, { passive: true });
    el.addEventListener("keydown", touch);
    el.addEventListener("focusin", touch);
    window.addEventListener("resize", measure);
    return () => {
      resized.disconnect();
      el.removeEventListener("scroll", settle);
      el.removeEventListener("pointerdown", touch);
      el.removeEventListener("touchstart", touch);
      el.removeEventListener("wheel", touch);
      el.removeEventListener("keydown", touch);
      el.removeEventListener("focusin", touch);
      window.removeEventListener("resize", measure);
    };
  }, []);

  const go = (at: number) => {
    const el = row.current;
    touched.current = true;
    const card = el ? visibleCards(el)[at] : undefined;
    if (!el || !card) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({
      left: el.scrollLeft + card.getBoundingClientRect().left - el.getBoundingClientRect().left - parseFloat(getComputedStyle(el).scrollPaddingLeft || "0"),
      behavior: reduce ? "auto" : "smooth",
    });
  };

  return (
    <div className="flex min-w-0 flex-col">
      <div
        ref={row}
        className={cn(
          "max-lg:-mx-(--spacing-gutter) max-lg:flex max-lg:snap-x max-lg:snap-mandatory max-lg:gap-3 max-lg:overflow-x-auto max-lg:scroll-px-(--spacing-gutter) max-lg:px-(--spacing-gutter) max-lg:pb-2 max-lg:[scrollbar-width:none]",
          "lg:grid lg:grid-cols-3 lg:items-stretch lg:gap-5",
        )}
      >
        {children}
      </div>
      {count > 1 && (
        <div className="flex justify-center lg:hidden">
          {Array.from({ length: count }, (_, at) => (
            <button
              key={at}
              type="button"
              onClick={() => go(at)}
              aria-label={t("todayGo", { n: at + 1, count })}
              aria-current={at === current ? "true" : undefined}
              className="flex h-5 min-w-5 items-center justify-center rounded-full px-0.5"
            >
              <span
                aria-hidden
                className={cn(
                  "block h-[7px] rounded-full transition-[width] duration-200 motion-reduce:transition-none",
                  at === current ? "w-[18px] bg-action" : "w-[7px] bg-muted opacity-50",
                )}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
