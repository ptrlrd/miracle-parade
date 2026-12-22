"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

export function StageNote({ children, progress = false }: { children: string; progress?: boolean }) {
  return (
    <p
      role="status"
      className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 px-4 text-center text-small font-bold text-muted"
    >
      {children}
      {progress && (
        <span aria-hidden className="relative block h-1.5 w-32 overflow-hidden rounded-full bg-panel-edge">
          <span className="stage-progress absolute inset-y-0 w-1/3 rounded-full bg-lantern" />
        </span>
      )}
    </p>
  );
}

export function ModelCanvas({
  src,
  fallback,
  label,
  className,
  onReady,
  onFail,
}: {
  src: string;
  fallback?: string;
  label: string;
  className?: string;
  onReady?: () => void;
  onFail?: () => void;
}) {
  const t = useTranslations("model");
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let stopped = false;
    let mounted: { dispose: () => void } | null = null;
    import("./single-model")
      .then(({ mountModel }) => mountModel(element, src, fallback))
      .then((model) => {
        if (stopped) return model.dispose();
        mounted = model;
        setState("ready");
        onReady?.();
      })
      .catch(() => {
        if (stopped) return;
        setState("failed");
        onFail?.();
      });
    return () => {
      stopped = true;
      mounted?.dispose();
    };
  }, [src, fallback, onReady, onFail]);

  return (
    <div
      ref={host}
      role="img"
      aria-label={label}
      title={state === "ready" ? t("hint") : undefined}
      className={cn("relative w-full overflow-hidden", className)}
    >
      {state === "loading" && <StageNote>{t("loading")}</StageNote>}
      {state === "failed" && <StageNote>{t("unavailable")}</StageNote>}
    </div>
  );
}
