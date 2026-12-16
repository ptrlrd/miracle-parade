"use client";

import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, Link2, Share2 } from "lucide-react";
import { chipClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { pagePost } from "@/lib/share-text";
import { SITE_URL } from "@/lib/site";

type Status = "copied" | "failed" | null;

function prefersSheet(): boolean {
  return typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches;
}

function XMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="currentColor">
      <path d="M17.75 3h3.07l-6.7 7.66L22 21h-6.17l-4.83-6.32L5.47 21H2.4l7.17-8.2L2 3h6.33l4.37 5.77zm-1.08 16.2h1.7L7.4 4.72H5.57z" />
    </svg>
  );
}

const MENU_WIDTH = 240;
const MENU_MARGIN = 8;

const ITEM =
  "flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-ctl px-3 text-left text-small font-extrabold text-ink transition-colors duration-150 hover:bg-panel focus-visible:bg-panel";

export function SharePage({ title, className }: { title: string; className?: string }) {
  const t = useTranslations("sharePage");
  const pathname = usePathname();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const [canShare, setCanShare] = useState(false);
  const [toRight, setToRight] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const url = `${SITE_URL}${pathname === "/" ? "" : pathname}`;
  const post = pagePost({ title, url, text: t("post", { title }) });

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    box.current?.querySelector<HTMLElement>("[data-share-item]")?.focus();
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(null), 2400);
    return () => window.clearTimeout(timer);
  }, [status]);

  const openSheet = () =>
    navigator.share({ title, text: post.text, url }).then(
      () => true,
      (error: unknown) => error instanceof DOMException && error.name === "AbortError",
    );

  const start = async () => {
    if (!open && prefersSheet() && (await openSheet())) return;
    const edge = box.current?.getBoundingClientRect().left ?? 0;
    setToRight(edge + MENU_WIDTH > document.documentElement.clientWidth - MENU_MARGIN);
    setCanShare(typeof navigator.share === "function");
    setOpen((now) => !now);
  };

  const copy = () => {
    if (!navigator.clipboard?.writeText) {
      setStatus("failed");
      return;
    }
    void navigator.clipboard.writeText(url).then(
      () => setStatus("copied"),
      () => setStatus("failed"),
    );
  };

  return (
    <div ref={box} className={cn("relative inline-flex", className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${id}menu`}
        onClick={() => void start()}
        className={cn(chipClasses({ touch: true }), "font-display text-small")}
      >
        <Share2 aria-hidden className="size-4" strokeWidth={2.6} />
        {t("button")}
      </button>
      {open && (
        <div
          id={`${id}menu`}
          role="group"
          aria-label={t("title")}
          className={cn(
            "absolute top-full z-30 mt-2 flex w-60 flex-col gap-0.5 rounded-tile border-2 border-line bg-paper p-1.5 text-ink shadow-[0_6px_0_var(--edge)]",
            toRight ? "right-0" : "left-0",
          )}
        >
          <button type="button" data-share-item onClick={copy} className={ITEM}>
            {status === "copied" ? (
              <Check aria-hidden className="size-4.5 text-tag-positive-ink" strokeWidth={2.6} />
            ) : (
              <Link2 aria-hidden className="size-4.5" strokeWidth={2.6} />
            )}
            {status === "copied" ? t("copied") : t("copyLink")}
          </button>
          <a href={post.x} target="_blank" rel="noopener noreferrer" className={ITEM} onClick={() => setOpen(false)}>
            <XMark className="size-4" />
            {t("postToX")}
          </a>
          {canShare && (
            <button
              type="button"
              className={ITEM}
              onClick={() => {
                setOpen(false);
                void openSheet();
              }}
            >
              <Share2 aria-hidden className="size-4.5" strokeWidth={2.6} />
              {t("more")}
            </button>
          )}
          <p role="status" className={cn("px-3 pt-1 pb-1.5 text-fine font-bold text-danger", status !== "failed" && "sr-only")}>
            {status === "failed" ? t("copyFailed") : status === "copied" ? t("copied") : ""}
          </p>
        </div>
      )}
    </div>
  );
}
