"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/app/components/ui";
import { isCut } from "@/lib/cutoff";

export interface CutoffItem {
  key: string;
  node: ReactNode;
}

export function CutoffList({
  items,
  cutoff,
  showAll,
  className,
  itemClassName,
  longNames = false,
}: {
  items: readonly CutoffItem[];
  cutoff: number;
  showAll: string;
  className?: string;
  itemClassName?: string;
  longNames?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const firstHidden = useRef<HTMLLIElement>(null);
  const cut = isCut(items.length, cutoff);
  useEffect(() => {
    if (open) firstHidden.current?.querySelector("a")?.focus();
  }, [open]);
  return (
    <>
      <ul className={className} data-long={longNames ? "" : undefined}>
        {items.map((item, at) => (
          <li
            key={item.key}
            ref={cut && at === cutoff ? firstHidden : undefined}
            hidden={cut && !open && at >= cutoff}
            className={itemClassName}
          >
            {item.node}
          </li>
        ))}
      </ul>
      {cut && !open && (
        <div className="mt-3">
          <Button variant="secondary" size="compact" onClick={() => setOpen(true)}>
            {showAll}
          </Button>
        </div>
      )}
    </>
  );
}
