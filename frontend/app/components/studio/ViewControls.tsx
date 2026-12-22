"use client";

import { Focus, Minus, Palette, Plus, Rotate3d, ScanFace, Settings2 } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CameraPreset } from "@/app/components/model/character-scene";
import { cn } from "@/lib/cn";
import { ICON, ICON_STROKE, stageButton } from "./studio-ui";

export function ViewControls({
  preset,
  autoRotate,
  canRotate,
  backdropName,
  onPreset,
  onAutoRotate,
  onReset,
  onZoom,
  onBackdrop,
  onSettings,
  className,
}: {
  preset: CameraPreset;
  autoRotate: boolean;
  canRotate: boolean;
  backdropName: string;
  onPreset: (preset: CameraPreset) => void;
  onAutoRotate: (on: boolean) => void;
  onReset: () => void;
  onZoom: (steps: number) => void;
  onBackdrop: () => void;
  onSettings: () => void;
  className?: string;
}) {
  const t = useTranslations("studio.view");
  const close = preset === "close";
  return (
    <div role="group" aria-label={t("label")} className={cn("flex flex-col items-end gap-1.5", className)}>
      <button
        type="button"
        aria-pressed={close}
        aria-label={t("closeUp")}
        title={close ? t("fullBody") : t("closeUp")}
        onClick={() => onPreset(close ? "full" : "close")}
        className={stageButton(close)}
      >
        <ScanFace aria-hidden className={ICON} strokeWidth={ICON_STROKE} />
      </button>
      {canRotate && (
        <button
          type="button"
          aria-pressed={autoRotate}
          aria-label={t("autoRotate")}
          title={t("autoRotate")}
          onClick={() => onAutoRotate(!autoRotate)}
          className={stageButton(autoRotate)}
        >
          <Rotate3d aria-hidden className={ICON} strokeWidth={ICON_STROKE} />
        </button>
      )}
      <button
        type="button"
        aria-label={t("resetView")}
        title={t("resetView")}
        onClick={onReset}
        className={stageButton()}
      >
        <Focus aria-hidden className={ICON} strokeWidth={ICON_STROKE} />
      </button>
      <div className="flex flex-col overflow-hidden rounded-ctl border border-line-strong bg-chip max-sm:hidden">
        <button
          type="button"
          aria-label={t("zoomIn")}
          title={t("zoomIn")}
          onClick={() => onZoom(1)}
          className="inline-flex size-10 cursor-pointer items-center justify-center text-ink transition-colors duration-150 hover:bg-raise"
        >
          <Plus aria-hidden className={ICON} strokeWidth={ICON_STROKE} />
        </button>
        <span aria-hidden className="mx-2 h-0.5 rounded-ctl bg-line" />
        <button
          type="button"
          aria-label={t("zoomOut")}
          title={t("zoomOut")}
          onClick={() => onZoom(-1)}
          className="inline-flex size-10 cursor-pointer items-center justify-center text-ink transition-colors duration-150 hover:bg-raise"
        >
          <Minus aria-hidden className={ICON} strokeWidth={ICON_STROKE} />
        </button>
      </div>
      <button
        type="button"
        aria-label={t("backdrop", { name: backdropName })}
        title={t("backdrop", { name: backdropName })}
        onClick={onBackdrop}
        className={stageButton()}
      >
        <Palette aria-hidden className={ICON} strokeWidth={ICON_STROKE} />
      </button>
      <button
        type="button"
        aria-label={t("settings")}
        title={t("settings")}
        onClick={onSettings}
        className={stageButton()}
      >
        <Settings2 aria-hidden className={ICON} strokeWidth={ICON_STROKE} />
      </button>
    </div>
  );
}
