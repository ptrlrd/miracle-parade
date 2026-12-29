"use client";

import { useId, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { useTranslations } from "next-intl";
import {
  CharacterStage,
  type DressedState,
  type StageHandle,
  type StageQuality,
  type StageSource,
  type StageStatus,
} from "@/app/components/model/CharacterStage";
import type { CameraPreset, Motion } from "@/app/components/model/character-scene";
import type { Look } from "@/lib/character";
import { cn } from "@/lib/cn";
import { pictureStyle, type PictureBackground } from "@/lib/studio-backgrounds";
import { canShow3d, StageState } from "./StageState";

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
  name,
  handle,
  backdropRef,
  picture,
  onStatus,
  onClipFailed,
  onAutoRotateStop,
  onResetView,
  source,
  neverBare,
  lively,
  onDressed,
  onRefused,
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
  name: string | null;
  handle: RefObject<StageHandle | null>;
  backdropRef?: RefObject<HTMLDivElement | null>;
  picture?: PictureBackground | null;
  onStatus?: (status: StageStatus) => void;
  onClipFailed: (id: string) => void;
  onAutoRotateStop: () => void;
  onResetView: () => void;
  source?: StageSource;
  neverBare?: boolean;
  lively?: boolean;
  onDressed?: (state: DressedState) => void;
  onRefused?: () => void;
  top?: ReactNode;
  bottom?: ReactNode;
  className?: string;
}) {
  const t = useTranslations("studio");
  const hint = useId();
  const [status, setStatus] = useState<StageStatus>("loading");
  const [attempt, setAttempt] = useState(0);
  const settle = (next: StageStatus) => {
    setStatus(next);
    onStatus?.(next);
  };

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
      {picture && (
        <div aria-hidden data-picture={picture.id} className="absolute inset-0" style={pictureStyle(picture)} />
      )}
      {top}
      <div
        tabIndex={0}
        role="group"
        aria-label={t("view.label")}
        onKeyDown={keys}
        aria-describedby={hint}
        className="absolute inset-0 rounded-panel outline-offset-[-4px] focus-visible:outline-[3px] focus-visible:outline-focus"
      >
        <CharacterStage
          key={attempt}
          ref={handle}
          look={look}
          label={label}
          motion={motion}
          quality={quality}
          cameraPreset={cameraPreset}
          autoRotate={autoRotate}
          touchAction="none"
          notes={false}
          onStatus={settle}
          onClipFailed={onClipFailed}
          onAutoRotateStop={onAutoRotateStop}
          source={source}
          neverBare={neverBare}
          lively={lively}
          onDressed={onDressed}
          onRefused={onRefused}
          className="h-full"
        />
        <p id={hint} className="sr-only">
          {t("a11y.keys")}
        </p>
      </div>
      {status !== "ready" && (
        <StageState
          state={status === "loading" ? "loading" : canShow3d() ? "failed" : "no3d"}
          name={name}
          onRetry={() => {
            settle("loading");
            setAttempt((count) => count + 1);
          }}
        />
      )}
      {bottom}
    </div>
  );
}
