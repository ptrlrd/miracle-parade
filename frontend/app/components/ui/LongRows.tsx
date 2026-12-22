"use client";

import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button } from "./Button";

const never = () => () => {};
const useScripted = () => useSyncExternalStore(never, () => true, () => false);

export function LongRows({ total, limit, children }: { total: number; limit?: 3 | 5 | 8 | 10; children: ReactNode }) {
  const t = useTranslations("common");
  const [open, setOpen] = useState(false);
  const script = useScripted();
  const holder = useRef<HTMLDivElement>(null);
  function toggle() {
    const next = !open;
    setOpen(next);
    if (!next) requestAnimationFrame(() => holder.current?.scrollIntoView({ block: "nearest" }));
  }
  return (
    <div className="long-rows" data-limit={script ? limit : undefined} data-open={open ? "" : undefined}>
      {children}
      <div ref={holder} hidden={limit !== undefined && !script} className="mt-2">
        <Button variant="secondary" aria-expanded={open} onClick={toggle}>
          {open ? t("showFewerRows") : t("showAllRows", { count: total })}
        </Button>
      </div>
    </div>
  );
}
