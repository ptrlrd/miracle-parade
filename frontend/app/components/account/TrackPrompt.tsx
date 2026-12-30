"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button, buttonClasses } from "@/app/components/ui";
import { signInHref } from "@/lib/editor-api";
import { useAccount } from "./account-store";
import { TRACK_PROMPT_EVENT } from "./tracking";

interface Opened {
  next: string;
  from: HTMLElement | null;
}

export function TrackPrompt() {
  const t = useTranslations("account");
  const status = useAccount().status;
  const [open, setOpen] = useState<Opened | null>(null);
  const box = useRef<HTMLElement>(null);
  const titleId = useId();

  const close = useCallback(() => {
    open?.from?.focus();
    setOpen(null);
  }, [open]);

  useEffect(() => {
    const show = () =>
      setOpen({
        next: `${window.location.pathname}${window.location.search}`,
        from: document.activeElement instanceof HTMLElement ? document.activeElement : null,
      });
    window.addEventListener(TRACK_PROMPT_EVENT, show);
    return () => window.removeEventListener(TRACK_PROMPT_EVENT, show);
  }, []);

  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>("[data-first]")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (!open || status === "signedIn") return null;
  const reachable = status !== "unavailable";

  return (
    <aside
      ref={box}
      role="dialog"
      aria-labelledby={titleId}
      className="on-sheet fixed inset-x-3 bottom-[calc(var(--spacing-tabbar,4rem)+env(safe-area-inset-bottom)+0.75rem)] z-notice mx-auto flex max-w-xl flex-wrap items-center justify-end gap-x-4 gap-y-2.5 rounded-[1.25rem] border-[3px] border-sheet-border bg-sheet px-3.5 py-3 text-ink shadow-[0_6px_0_var(--edge)] sm:px-4 lg:bottom-3"
    >
      <div className="min-w-0 flex-1 basis-64">
        <p id={titleId} className="font-display text-base font-extrabold">
          {t("trackPromptTitle")}
        </p>
        <p className="text-fine sm:text-small">{reachable ? t("trackPromptBody") : t("unavailable")}</p>
      </div>
      <div className="flex flex-none gap-2">
        <Button variant="secondary" size="sm" onClick={close} data-first={reachable ? undefined : ""}>
          {t("notNow")}
        </Button>
        {reachable && (
          <a data-first="" href={signInHref(open.next)} className={buttonClasses({ size: "sm" })}>
            {t("signIn")}
          </a>
        )}
      </div>
    </aside>
  );
}
