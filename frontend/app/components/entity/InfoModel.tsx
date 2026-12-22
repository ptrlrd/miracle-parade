"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Box, Maximize2 } from "lucide-react";
import Modal from "@/app/components/shell/Modal";
import { DialogClose } from "@/app/components/ui/DialogClose";
import { ModelCanvas } from "@/app/components/model/ModelCanvas";
import { cn } from "@/lib/cn";
import { neighborModelSources } from "@/lib/neighbor-model";
import { MODELS_URL } from "@/lib/site";

const CONTROL =
  "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-ctl bg-chip px-3.5 text-fine font-bold text-ink transition-colors duration-150 hover:bg-peach";

function lowData(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return Boolean(connection?.saveData) || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function InfoModel({
  id,
  label,
  hasModel,
  poster,
}: {
  id: string;
  label: string;
  hasModel: boolean;
  poster: ReactNode;
}) {
  const t = useTranslations("detail");
  const frame = useRef<HTMLDivElement>(null);
  const model = hasModel && Boolean(MODELS_URL);
  const [mode, setMode] = useState<"poster" | "live">("poster");
  const [held, setHeld] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const shown = useCallback(() => setReady(true), []);
  const lost = useCallback(() => {
    setFailed(true);
    setMode("poster");
  }, []);

  useEffect(() => {
    if (!model) return;
    if (lowData()) {
      const hold = globalThis.setTimeout(() => setHeld(true), 0);
      return () => globalThis.clearTimeout(hold);
    }
    const element = frame.current;
    if (!element) return;
    let cancel = () => {};
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      const start = () => setMode("live");
      if (typeof window.requestIdleCallback === "function") {
        const handle = window.requestIdleCallback(start, { timeout: 2000 });
        cancel = () => window.cancelIdleCallback(handle);
      } else {
        const handle = globalThis.setTimeout(start, 300);
        cancel = () => globalThis.clearTimeout(handle);
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancel();
    };
  }, [model]);

  const { src, fallback } = neighborModelSources(MODELS_URL, id);
  return (
    <div className="mb-4">
      <div
        ref={frame}
        className="relative mx-auto aspect-square w-full max-w-60 overflow-hidden rounded-tile bg-panel-edge lg:max-w-none"
      >
        <div
          aria-hidden={ready}
          className={cn(
            "absolute inset-0 grid place-items-center motion-safe:transition-opacity motion-safe:duration-300",
            ready && "opacity-0",
          )}
        >
          {poster}
        </div>
        {mode === "live" && !failed && (
          <div
            className={cn(
              "absolute inset-0 motion-safe:transition-opacity motion-safe:duration-300",
              ready ? "opacity-100" : "opacity-0",
            )}
          >
            <ModelCanvas src={src} fallback={fallback} label={label} onReady={shown} onFail={lost} className="absolute inset-0 h-full" />
          </div>
        )}
      </div>
      {model && !failed && (
        <div className="mt-2 flex flex-wrap gap-2">
          {held && mode === "poster" && (
            <button
              type="button"
              onClick={() => {
                setHeld(false);
                setMode("live");
              }}
              className={CONTROL}
            >
              <Box aria-hidden className="size-4" />
              {t("view3d")}
            </button>
          )}
          {ready && (
            <button type="button" aria-haspopup="dialog" onClick={() => setExpanded(true)} className={CONTROL}>
              <Maximize2 aria-hidden className="size-4" />
              {t("expandModel")}
            </button>
          )}
        </div>
      )}
      {expanded && (
        <Modal onClose={() => setExpanded(false)} label={label} className="items-center justify-center p-3 sm:p-6">
          <div className="on-sheet flex max-h-[92dvh] w-full max-w-3xl flex-col bg-sheet text-ink sm:rounded-panel">
            <header className="flex flex-none items-center justify-between gap-3 px-3.5 pt-3.5 pb-2 sm:px-5 sm:pt-5">
              <h2 className="font-display text-headline leading-tight font-extrabold">{label}</h2>
              <DialogClose onClose={() => setExpanded(false)} />
            </header>
            <ModelCanvas src={src} fallback={fallback} label={label} className="h-[70dvh] bg-ground" />
          </div>
        </Modal>
      )}
    </div>
  );
}
