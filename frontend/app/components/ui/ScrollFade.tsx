"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export function ScrollFade({ children, className }: { children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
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
  }, []);

  return (
    <div
      ref={box}
      data-fade-start={edges.start || undefined}
      data-fade-end={edges.end || undefined}
      className={cn("scroll-fade", className)}
    >
      {children}
    </div>
  );
}
