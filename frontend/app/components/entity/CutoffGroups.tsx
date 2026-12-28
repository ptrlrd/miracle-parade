"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/app/components/ui";
import type { CutoffItem } from "./CutoffList";

export interface CutoffGroup {
  key: string;
  heading: ReactNode;
  shown: number;
  items: readonly CutoffItem[];
}

export function CutoffGroups({
  groups,
  showAll,
  className,
  itemClassName,
}: {
  groups: readonly CutoffGroup[];
  showAll: string;
  className?: string;
  itemClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const firstHidden = useRef<HTMLLIElement>(null);
  const firstCut = groups.find((group) => group.shown < group.items.length);
  useEffect(() => {
    if (open) firstHidden.current?.querySelector("a")?.focus();
  }, [open]);
  return (
    <>
      {groups.map((group) => (
        <div key={group.key} className="mt-4 first:mt-0">
          {group.heading}
          <ul className={className}>
            {group.items.map((item, at) => (
              <li
                key={item.key}
                ref={group === firstCut && at === group.shown ? firstHidden : undefined}
                hidden={!open && at >= group.shown}
                className={itemClassName}
              >
                {item.node}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {firstCut && !open && (
        <div className="mt-3">
          <Button variant="secondary" size="compact" onClick={() => setOpen(true)}>
            {showAll}
          </Button>
        </div>
      )}
    </>
  );
}
