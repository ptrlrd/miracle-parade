"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button } from "./Button";

export function RowLimit({
  total,
  showAll,
  showFewer,
  children,
}: {
  total: number;
  showAll?: string;
  showFewer?: string;
  children: ReactNode;
}) {
  const t = useTranslations("common");
  const [open, setOpen] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const id = useId();
  function toggle() {
    const next = !open;
    setOpen(next);
    if (!next) requestAnimationFrame(() => holder.current?.scrollIntoView({ block: "nearest" }));
  }
  return (
    <div id={id} className="row-limit" data-open={open ? "" : undefined}>
      {children}
      <div ref={holder} className="mt-2">
        <Button variant="secondary" size="compact" aria-expanded={open} aria-controls={id} onClick={toggle}>
          {open ? (showFewer ?? t("showFewerRows")) : (showAll ?? t("showAllRows", { count: total }))}
        </Button>
      </div>
    </div>
  );
}
