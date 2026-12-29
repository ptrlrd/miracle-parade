"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { buttonClasses } from "@/app/components/ui";

export function StudioPanel({
  id,
  title,
  onClose,
  children,
}: {
  id: string;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useTranslations("studio");
  const labelId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    const header = heading.current?.parentElement;
    const top = body.current?.getBoundingClientRect().top ?? 0;
    if (!header || getComputedStyle(header).position !== "sticky") return;
    const edge = header.getBoundingClientRect().bottom;
    if (top < edge - 1) window.scrollBy({ top: top - edge, behavior: "instant" });
  }, []);

  return (
    <div id={id} role="group" aria-labelledby={labelId} className="contents">
      <div className="studio-tabs studio-panel-head">
        <h2 ref={heading} id={labelId} tabIndex={-1} className="min-w-0 text-subhead break-words">
          {title}
        </h2>
        <button type="button" onClick={onClose} className={buttonClasses({ variant: "secondary", size: "compact" })}>
          {t("panel.done")}
        </button>
      </div>
      <div ref={body} className="studio-panel">
        <div className="studio-scroller">{children}</div>
      </div>
    </div>
  );
}
