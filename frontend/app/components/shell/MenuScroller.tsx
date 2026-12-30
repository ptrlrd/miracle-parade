"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "./icons";

export function MenuScroller({
  className,
  onScroll,
  children,
}: {
  className?: string;
  onScroll?: (list: HTMLDivElement) => void;
  children: ReactNode;
}) {
  const observer = useRef<ResizeObserver | null>(null);
  const [more, setMore] = useState(false);
  const measure = (list: HTMLElement) => setMore(list.scrollHeight - list.scrollTop - list.clientHeight > 8);
  const attach = useCallback((list: HTMLDivElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!list) return;
    observer.current = new ResizeObserver(() => measure(list));
    observer.current.observe(list);
    if (list.firstElementChild) observer.current.observe(list.firstElementChild);
  }, []);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={attach}
        onScroll={(event) => {
          measure(event.currentTarget);
          onScroll?.(event.currentTarget);
        }}
        className={cn("relative min-h-0 flex-1 overflow-y-auto overscroll-contain", className)}
      >
        {children}
      </div>
      {more && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-sheet to-transparent pt-8 pb-0.5"
        >
          <span className="flex size-8 items-center justify-center rounded-full bg-bar text-snow">
            <Icon name="chevron" className="size-4 rotate-90" />
          </span>
        </span>
      )}
    </div>
  );
}
