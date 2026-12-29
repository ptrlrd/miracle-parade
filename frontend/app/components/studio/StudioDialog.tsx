"use client";

import { trapTab } from "@/lib/focus-trap";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

export function StudioDialog({
  title,
  onClose,
  children,
  footer,
  wide = false,
  low = false,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  low?: boolean;
}) {
  const t = useTranslations("studio.details");
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const closing = useRef(onClose);

  useEffect(() => {
    closing.current = onClose;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
    heading.current?.focus({ preventScroll: true });
    return () => {
      if (dialog.open) dialog.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}title`}
      onKeyDown={(event) => trapTab(event, ref.current)}
      onCancel={(event) => {
        event.preventDefault();
        closing.current();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) closing.current();
      }}
      className={cn(
        "sheet m-auto w-[calc(100%-2rem)] flex-col overflow-hidden p-0 text-ink open:flex",
        low ? "mb-0 max-h-[52dvh] rounded-b-none border-b-0 backdrop:bg-scrim/20" : "max-h-[min(88dvh,46rem)] backdrop:bg-scrim/70",
        wide ? "max-w-3xl" : "max-w-lg",
        !low && "max-sm:max-h-[88dvh]",
        "max-sm:mb-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:border-b-0",
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b-2 border-panel py-2 pr-2 pl-4 sm:pl-5">
        <h2 ref={heading} tabIndex={-1} id={`${id}title`} className="min-w-0 text-subhead break-words">
          {title}
        </h2>
        <button
          type="button"
          aria-label={t("close")}
          onClick={() => closing.current()}
          className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-ctl text-ink transition-colors duration-150 hover:bg-raise"
        >
          <X aria-hidden className="size-5" strokeWidth={2.5} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">{children}</div>
      {footer && (
        <div className="flex flex-wrap items-center gap-2 border-t-2 border-panel px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-5 sm:pb-4">
          {footer}
        </div>
      )}
    </dialog>
  );
}
