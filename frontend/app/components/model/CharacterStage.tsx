"use client";

import { useEffect, useImperativeHandle, useMemo, useReducer, useRef, useState, type Ref } from "react";
import { useTranslations } from "next-intl";
import { CHARACTER_URL, useCharacterManifest, type ManifestState } from "@/app/components/character/manifest-store";
import { resolveOutfit, type Look } from "@/lib/character";
import type { ActionEntry } from "@/lib/character-actions";
import { NO_TROUBLE, inTrouble, refusalOutcome, stageTrouble } from "@/lib/dressed";
import { cn } from "@/lib/cn";
import { NEIGHBOR_PHOTO_FRAMING, NEIGHBOR_STUDIO_FRAMING } from "@/lib/stage-framing";
import { StageNote } from "./ModelCanvas";
import type { CameraPreset, CharacterScene, Motion } from "./character-scene";
import type { SnapshotOptions } from "./orbit-stage";
import type { PhotoView } from "@/lib/passport-recipe";

export type StageStatus = "loading" | "ready" | "failed";

export interface StageQuality {
  antialias: boolean;
  pixelRatioCap: number;
  frameCap: number | null;
}

export interface StageHandle {
  snapshot: (options?: SnapshotOptions) => string | null;
  setCamera: (preset: CameraPreset) => void;
  zoom: (steps: number) => void;
  pan: (right: number, up: number) => void;
  orbit: (turns: number, tilts: number) => void;
  resetView: () => void;
  pixelRatio: () => number | null;
  readView: () => PhotoView | null;
  showView: (view: PhotoView) => boolean;
  playingClip: () => string | null;
  playbackTime: () => number | null;
  seek: (time: number) => boolean;
  showOff: (action: ActionEntry) => void;
  endShowOff: () => void;
}

export interface StageSource {
  state: ManifestState;
  base: string;
  clipBase?: string;
}

export interface DressedState {
  worn: number;
  lost: number;
}

const DRESS_TIMEOUT = 30_000;

export function CharacterStage({
  look,
  label,
  className,
  motion,
  quality,
  cameraPreset = "full",
  autoRotate,
  touchAction,
  still,
  pan = false,
  frozen = false,
  onStatus,
  onDressed,
  onClipFailed,
  onAutoRotateStop,
  ref,
  notes = true,
  dressedOnly = false,
  onUnavailable,
  onRecovered,
  source,
  neverBare = false,
  coveredOnly = false,
  trimTail = false,
  lively = false,
  easeIn = false,
  onRefused,
  onShown,
}: {
  look: Look;
  label: string;
  className?: string;
  motion?: Motion | null;
  quality?: StageQuality;
  cameraPreset?: CameraPreset;
  autoRotate?: boolean;
  touchAction?: string;
  still?: boolean;
  pan?: boolean;
  frozen?: boolean;
  onStatus?: (status: StageStatus) => void;
  onDressed?: (state: DressedState) => void;
  onClipFailed?: (id: string) => void;
  onAutoRotateStop?: () => void;
  ref?: Ref<StageHandle>;
  notes?: boolean;
  dressedOnly?: boolean;
  onUnavailable?: () => void;
  onRecovered?: () => void;
  source?: StageSource;
  neverBare?: boolean;
  coveredOnly?: boolean;
  trimTail?: boolean;
  lively?: boolean;
  easeIn?: boolean;
  onRefused?: () => void;
  onShown?: (look: Look) => void;
}) {
  const t = useTranslations("model");
  const own = useCharacterManifest(source === undefined);
  const state = source?.state ?? own;
  const base = source?.base ?? CHARACTER_URL;
  const clipBase = source?.clipBase;
  const manifest = state.status === "ready" ? state.manifest : null;
  const host = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<CharacterScene | null>(null);
  const [trouble, tell] = useReducer(stageTrouble, NO_TROUBLE);
  const failed = inTrouble(trouble);
  const wasUnavailable = useRef(false);
  const [revealed, setRevealed] = useState(false);
  const [missing, setMissing] = useState(0);
  const [dressedKey, setDressedKey] = useState<string | null>(null);
  const listeners = useRef({ onStatus, onDressed, onClipFailed, onAutoRotateStop, onRefused, onShown });
  const preset = useRef(cameraPreset);
  const antialias = quality?.antialias ?? true;

  useEffect(() => {
    listeners.current = { onStatus, onDressed, onClipFailed, onAutoRotateStop, onRefused, onShown };
  });

  useEffect(() => {
    const element = host.current;
    if (!element || !manifest) return;
    let stopped = false;
    let made: CharacterScene | null = null;
    import("./character-scene")
      .then(({ CharacterScene }) =>
        CharacterScene.create(element, manifest, base, {
          ...(clipBase ? { clipBase } : {}),
          ...(still === undefined ? {} : { still }),
          antialias,
          pan,
          ...(lively
            ? { framing: NEIGHBOR_STUDIO_FRAMING, lively: true }
            : neverBare
              ? { framing: NEIGHBOR_PHOTO_FRAMING }
              : {}),
          ...(trimTail ? { trimTail: true } : {}),
          ...(easeIn ? { easeIn: true } : {}),
          ...(touchAction ? { touchAction } : {}),
        }),
      )
      .then((created) => {
        if (stopped) return created.dispose();
        made = created;
        created.onReveal = () => {
          setRevealed(true);
          listeners.current.onStatus?.("ready");
        };
        created.onClipFailed = (id) => listeners.current.onClipFailed?.(id);
        created.view.onTouch = () => listeners.current.onAutoRotateStop?.();
        setScene(created);
      })
      .catch(() => {
        if (stopped) return;
        tell("broken");
        listeners.current.onStatus?.("failed");
      });
    return () => {
      stopped = true;
      made?.dispose();
      setScene(null);
      setRevealed(false);
    };
  }, [manifest, base, clipBase, antialias, touchAction, still, pan, neverBare, trimTail, lively, easeIn]);

  useEffect(() => {
    if (state.status === "missing") listeners.current.onStatus?.("failed");
  }, [state.status]);

  const lookKey = JSON.stringify(look);
  const outfit = useMemo(
    () => (manifest ? resolveOutfit(manifest, JSON.parse(lookKey) as Look) : null),
    [manifest, lookKey],
  );

  useEffect(() => {
    if (!scene || !outfit) return;
    let stopped = false;
    const wearing = (lost: number) => {
      if (stopped) return;
      setMissing(lost);
      if (dressedOnly && outfit.worn.length > 0 && lost >= outfit.worn.length) {
        tell("refused");
      } else {
        tell("covered");
        setDressedKey(lookKey);
        if (wasUnavailable.current && scene.hasShown) listeners.current.onStatus?.("ready");
      }
      listeners.current.onDressed?.({ worn: outfit.worn.length, lost });
      if (neverBare) listeners.current.onShown?.(JSON.parse(lookKey) as Look);
    };
    scene
      .show(outfit, neverBare || coveredOnly, wearing)
      .then((lost) => {
        if (stopped) return;
        if (lost === null) {
          setMissing(scene.refusedPieces);
          if (refusalOutcome(scene.hasShown) === "keep") {
            listeners.current.onRefused?.();
          } else {
            tell("refused");
            listeners.current.onStatus?.("failed");
          }
          return;
        }
        wearing(lost);
      })
      .catch(() => {
        if (stopped) return;
        if (dressedOnly) tell("refused");
        if ((neverBare || coveredOnly) && !scene.hasShown) {
          tell("refused");
          listeners.current.onStatus?.("failed");
        }
      });
    return () => {
      stopped = true;
    };
  }, [scene, outfit, lookKey, dressedOnly, neverBare, coveredOnly]);

  useEffect(() => {
    if (scene && motion !== undefined) scene.setMotion(motion);
  }, [scene, motion]);

  useEffect(() => {
    scene?.setFrozen(frozen);
  }, [scene, frozen]);

  useEffect(() => {
    if (scene && autoRotate !== undefined) scene.view.setAutoRotate(autoRotate);
  }, [scene, autoRotate]);

  useEffect(() => {
    if (!scene || !quality) return;
    scene.view.setLimits(quality.pixelRatioCap, quality.frameCap);
  }, [scene, quality]);

  useEffect(() => {
    preset.current = cameraPreset;
    if (scene) scene.setCamera(cameraPreset);
  }, [scene, cameraPreset]);

  useImperativeHandle(
    ref,
    () => ({
      snapshot: (options) => (scene ? scene.snapshot(options) : null),
      setCamera: (next) => scene?.setCamera(next),
      zoom: (steps) => scene?.view.zoom(steps),
      pan: (right, up) => scene?.view.pan(right, up),
      orbit: (turns, tilts) => scene?.view.orbit(turns, tilts),
      resetView: () => {
        if (!scene) return;
        if (preset.current === "close") scene.setCamera("close");
        else scene.view.resetView();
      },
      pixelRatio: () => (scene ? scene.pixelRatio : null),
      readView: () => (scene ? scene.view.readView() : null),
      showView: (view) => (scene ? scene.view.showView(view) : false),
      playingClip: () => (scene ? scene.playingClip() : null),
      playbackTime: () => (scene ? scene.playbackTime() : null),
      seek: (time) => (scene ? scene.seek(time) : false),
      showOff: (action) => void scene?.showOff(action),
      endShowOff: () => scene?.endShowOff(),
    }),
    [scene],
  );

  const dressed = !dressedOnly || (scene !== null && dressedKey === lookKey);
  const shown = revealed && dressed;
  const unavailable = failed || state.status === "missing";

  useEffect(() => {
    if (!dressedOnly || dressed || unavailable) return;
    const timer = window.setTimeout(() => tell("late"), DRESS_TIMEOUT);
    return () => window.clearTimeout(timer);
  }, [dressedOnly, dressed, unavailable]);

  useEffect(() => {
    if (unavailable) onUnavailable?.();
    else if (shown) onRecovered?.();
    wasUnavailable.current = unavailable;
  }, [unavailable, shown, onUnavailable, onRecovered]);

  return (
    <div
      ref={host}
      role="img"
      aria-label={label}
      aria-busy={!unavailable && !shown}
      title={scene && dressed ? t("hint") : undefined}
      className={cn(
        "relative w-full overflow-hidden",
        dressedOnly && "[&>canvas]:transition-opacity [&>canvas]:duration-300 motion-reduce:[&>canvas]:transition-none",
        ((dressedOnly && !dressed) || unavailable) && "[&>canvas]:opacity-0",
        className,
      )}
    >
      {notes &&
        (unavailable ? (
          <StageNote>{t("unavailable")}</StageNote>
        ) : !shown ? (
          <StageNote progress={dressedOnly}>{t("loading")}</StageNote>
        ) : null)}
      {(shown || failed) && missing > 0 && (
        <p
          role="status"
          className="pointer-events-none absolute inset-x-0 bottom-1 px-3 text-center text-micro font-bold text-muted"
        >
          {t("piecesMissing", { count: missing })}
        </p>
      )}
    </div>
  );
}
