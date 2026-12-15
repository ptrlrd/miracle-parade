"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

const WIDE = "(min-width: 40rem)";

export function Shelf({
  name,
  openWide = false,
  title,
  children,
}: {
  name: string;
  openWide?: boolean;
  title: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (openWide && ref.current && window.matchMedia(WIDE).matches) ref.current.open = true;
  }, [openWide]);
  return (
    <details ref={ref} name={name} className="panel group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-display text-subhead font-extrabold [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown
          aria-hidden
          className="size-5 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      {children}
    </details>
  );
}
