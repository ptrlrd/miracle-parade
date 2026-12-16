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
          <span className="stage-progress absolute inset-y-0 w-1/3 rounded-full bg-section-bright" />
        </span>
      )}
    </p>
  );
}

export function ModelCanvas({
  src,
  label,
  className,
}: {
  src: string;
  label: string;
  className?: string;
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
      .then(({ mountModel }) => mountModel(element, src))
      .then((model) => {
        if (stopped) return model.dispose();
        mounted = model;
        setState("ready");
      })
      .catch(() => {
        if (!stopped) setState("failed");
      });
    return () => {
      stopped = true;
      mounted?.dispose();
    };
  }, [src]);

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
