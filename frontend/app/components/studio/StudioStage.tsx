"use client";

import { useId, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { useTranslations } from "next-intl";
import {
  CharacterStage,
  type StageHandle,
  type StageQuality,
  type StageSource,
  type StageStatus,
} from "@/app/components/model/CharacterStage";
import type { CameraPreset, Motion } from "@/app/components/model/character-scene";
import type { Look } from "@/lib/character";
import { cn } from "@/lib/cn";

const ORBIT_KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export function StudioStage({
  look,
  motion,
  quality,
  cameraPreset,
  autoRotate,
  backdrop,
  label,
  handle,
  backdropRef,
  onStatus,
  onClipFailed,
  onAutoRotateStop,
  onResetView,
  source,
  neverBare,
  lively,
  onDressed,
  onRefused,
  onShown,
  top,
  bottom,
  className,
}: {
  look: Look;
  motion: Motion | null;
  quality: StageQuality;
  cameraPreset: CameraPreset;
  autoRotate: boolean;
  backdrop: string;
  label: string;
  handle: RefObject<StageHandle | null>;
  backdropRef?: RefObject<HTMLDivElement | null>;
  onStatus?: (status: StageStatus) => void;
  onClipFailed: (id: string) => void;
  onAutoRotateStop: () => void;
  onResetView: () => void;
  source?: StageSource;
  neverBare?: boolean;
  lively?: boolean;
  onDressed?: () => void;
  onRefused?: () => void;
  onShown?: (look: Look) => void;
  top?: ReactNode;
  bottom?: ReactNode;
  className?: string;
}) {
  const t = useTranslations("studio");
  const hint = useId();
  const [status, setStatus] = useState<StageStatus>("loading");

  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey) return;
    const orbit = ORBIT_KEYS[event.key];
    if (orbit) handle.current?.orbit(orbit[0], orbit[1]);
    else if (event.key === "+" || event.key === "=") handle.current?.zoom(1);
    else if (event.key === "-" || event.key === "_") handle.current?.zoom(-1);
    else if (event.key === "0") onResetView();
    else return;
    event.preventDefault();
    if (orbit) onAutoRotateStop();
  };

  return (
    <div
      ref={backdropRef}
      data-backdrop={backdrop}
      className={cn("studio-backdrop relative isolate overflow-hidden rounded-panel", className)}
    >
      <div
        tabIndex={0}
        role="group"
        aria-label={t("view.label")}
        onKeyDown={keys}
        aria-describedby={hint}
        className="absolute inset-0 rounded-panel outline-offset-[-4px] max-lg:top-[3.25rem] focus-visible:outline-[3px] focus-visible:outline-focus"
      >
        <CharacterStage
          ref={handle}
          look={look}
          label={label}
          motion={motion}
          quality={quality}
          cameraPreset={cameraPreset}
          autoRotate={autoRotate}
          touchAction="none"
          notes={false}
          onStatus={(next) => {
            setStatus(next);
            onStatus?.(next);
          }}
          onClipFailed={onClipFailed}
          onAutoRotateStop={onAutoRotateStop}
          source={source}
          neverBare={neverBare}
          lively={lively}
          onDressed={onDressed}
          onRefused={onRefused}
          onShown={onShown}
          className="h-full"
        />
        <p id={hint} className="sr-only">
          {t("a11y.keys")}
        </p>
      </div>
      {status !== "ready" && (
        <p
          role="status"
          className="pointer-events-none absolute inset-0 grid place-items-center pr-16 pl-4 text-center"
        >
          <span className="inline-flex min-h-10 max-w-full items-center gap-2.5 rounded-ctl border border-line-strong bg-chip px-4 py-1.5 font-display text-balance text-small font-extrabold text-ink">
            {status === "loading" && (
              <span aria-hidden className="size-2.5 rounded-ctl bg-action motion-safe:animate-pulse" />
            )}
            {status === "loading" ? t("loading") : null}
            {status === "failed" ? <StageFailed /> : null}
          </span>
        </p>
      )}
      {top}
      {bottom}
    </div>
  );
}

function StageFailed() {
  const t = useTranslations("model");
  return <>{t("unavailable")}</>;
}
