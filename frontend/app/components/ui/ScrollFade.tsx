"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { cn } from "@/lib/cn";

export function useScrollEdges(box: RefObject<HTMLElement | null>): {
  "data-fade-start"?: true;
  "data-fade-end"?: true;
} {
  const [edges, setEdges] = useState({ start: false, end: false });

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => {
      const room = element.scrollWidth - element.clientWidth;
      const start = element.scrollLeft > 1;
      const end = room > 1 && element.scrollLeft < room - 1;
      setEdges((was) => (was.start === start && was.end === end ? was : { start, end }));
    };
    const watcher = new ResizeObserver(measure);
    watcher.observe(element);
    if (element.firstElementChild) watcher.observe(element.firstElementChild);
    element.addEventListener("scroll", measure, { passive: true });
    return () => {
      watcher.disconnect();
      element.removeEventListener("scroll", measure);
    };
  }, [box]);

  return {
    ...(edges.start ? { "data-fade-start": true as const } : {}),
    ...(edges.end ? { "data-fade-end": true as const } : {}),
  };
}

export function ScrollFade({ children, className }: { children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const edges = useScrollEdges(box);
  return (
    <div
      ref={box}
      {...edges}
      onFocus={(event) => {
        if (event.target !== event.currentTarget) event.target.scrollIntoView({ inline: "nearest", block: "nearest" });
      }}
      tabIndex={edges["data-fade-start"] || edges["data-fade-end"] ? 0 : undefined}
      className={cn("scroll-fade", className)}
    >
      {children}
    </div>
  );
}
