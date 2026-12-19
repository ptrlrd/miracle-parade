"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Camera, Minus, Pause, Play, Plus, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCharacterActions } from "@/app/components/character/actions-store";
import { useCharacter } from "@/app/components/character/character-store";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { CharacterStage, type StageHandle, type StageStatus } from "@/app/components/model/CharacterStage";
import type { Motion } from "@/app/components/model/character-scene";
import { ActionPicker } from "@/app/components/studio/ActionPicker";
import { StudioDialog } from "@/app/components/studio/StudioDialog";
import { stageButton } from "@/app/components/studio/studio-ui";
import { Button } from "@/app/components/ui";
import { PhotoBackdrop } from "@/app/components/tools/PhotoBackdrop";
import { PhotoBackgroundPicker } from "@/app/components/tools/PhotoBackgroundPicker";
import { Link } from "@/i18n/navigation";
import { resolveAction } from "@/lib/character-actions";
import { STUDIO_PATH, resolveOutfit, withStarter } from "@/lib/character";
import { ApiError, editorApi } from "@/lib/editor-api";
import {
  PHOTO_RATIO,
  PHOTO_SIZE,
  blobBase64,
  composePhoto,
  hasCharacter,
} from "@/lib/passport-photo";
import { readBackground, writeBackground, type PhotoBackgroundId } from "@/lib/passport-backgrounds";
import { profileLook } from "@/lib/profile-look";
import { withReturn } from "@/lib/studio-return";

const ORBIT_KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const CORNERS = ["top-3 left-3 border-t-[3px] border-l-[3px] rounded-tl-lg", "top-3 right-3 border-t-[3px] border-r-[3px] rounded-tr-lg", "bottom-3 left-3 border-b-[3px] border-l-[3px] rounded-bl-lg", "right-3 bottom-3 border-r-[3px] border-b-[3px] rounded-br-lg"];

export default function PassportPhotoBooth({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (photo: string) => void;
}) {
  const t = useTranslations("marketBoard.card.booth");
  const view = useTranslations("studio.view");
  const saved = useCharacter();
  const source = useCharacterManifest(true);
  const manifest = source.status === "ready" ? source.manifest : null;
  const actions = useCharacterActions();
  const index = actions.status === "ready" ? actions.index : null;
  const handle = useRef<StageHandle>(null);
  const [wearing, setWearing] = useState<string[] | null>(null);
  const [pose, setPose] = useState<string | null>(null);
  const [frozen, setFrozen] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [unavailable, setUnavailable] = useState<ReadonlySet<string>>(new Set());
  const [status, setStatus] = useState<StageStatus>("loading");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [background, setBackground] = useState<PhotoBackgroundId>(readBackground);
  const own = hasCharacter(saved);

  const chooseBackground = (id: PhotoBackgroundId) => {
    setBackground(id);
    writeBackground(id);
  };

  useEffect(() => {
    if (own) return;
    let current = true;
    editorApi
      .blueprintSocial()
      .then((me) => current && setWearing(me.profile?.wearing ?? []))
      .catch(() => current && setWearing([]));
    return () => {
      current = false;
    };
  }, [own]);

  const look = useMemo(() => {
    if (!manifest) return null;
    if (own && saved) return saved;
    if (wearing && wearing.length > 0) return profileLook(manifest, saved, wearing);
    return wearing ? withStarter(manifest, saved) : null;
  }, [manifest, own, saved, wearing]);
  const starterOutfit = !own && wearing !== null && wearing.length === 0;

  const worn = useMemo(
    () => (manifest && look ? resolveOutfit(manifest, look).worn.map((entry) => entry.piece) : []),
    [manifest, look],
  );
  const resolved = index ? resolveAction(index, worn, pose) : null;
  const clipId = resolved?.clip?.id ?? null;
  const clipBroken = clipId ? unavailable.has(clipId) : false;
  const motion = useMemo<Motion | null>(
    () =>
      resolved
        ? {
            clip: clipBroken ? null : resolved.clip,
            rest: resolved.rest && !unavailable.has(resolved.rest.id) ? resolved.rest : null,
            still: resolved.still,
            handheldVisible: resolved.handheldVisible,
            playing: Boolean(resolved.clip) && !clipBroken,
          }
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [index, clipId, clipBroken, resolved?.handheldVisible, resolved?.still, resolved?.rest?.id, unavailable],
  );

  const stopRotation = () => setAutoRotate(false);
  const pick = (id: string | null) => {
    setPose(id);
    setFrozen(false);
  };
  const freeze = () => {
    setFrozen((now) => !now);
    setAutoRotate(false);
  };
  const move = (right: number, up: number) => {
    handle.current?.pan(right, up);
    stopRotation();
  };

  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey) return;
    const turn = ORBIT_KEYS[event.key];
    if (turn && event.shiftKey) move(-turn[0], -turn[1]);
    else if (turn) {
      handle.current?.orbit(turn[0], turn[1]);
      stopRotation();
    } else if (event.key === "+" || event.key === "=") handle.current?.zoom(1);
    else if (event.key === "-" || event.key === "_") handle.current?.zoom(-1);
    else if (event.key === "0") handle.current?.resetView();
    else return;
    event.preventDefault();
  };

  async function use() {
    const figure = handle.current?.snapshot({ width: PHOTO_SIZE.width, height: PHOTO_SIZE.height, type: "image/png" });
    if (!figure) {
      setProblem(t("captureFailed"));
      return;
    }
    setBusy(true);
    setProblem("");
    try {
      const picture = await composePhoto(figure, background);
      const result = await editorApi.setPassportPhoto(await blobBase64(picture));
      onSaved(result.photo);
    } catch (error) {
      setProblem(error instanceof ApiError && error.status === 503 ? t("off") : t("failed"));
      setBusy(false);
    }
  }

  const ready = look !== null && status === "ready";

  return (
    <StudioDialog
      wide
      title={t("title")}
      onClose={onClose}
      footer={
        look ? (
          <>
            <Button variant="primary" className="min-h-11" disabled={!ready || busy} onClick={() => void use()}>
              <Camera aria-hidden className="size-4" strokeWidth={2.5} />
              {busy ? t("saving") : t("use")}
            </Button>
            <Button variant="quiet" className="min-h-11" onClick={onClose}>
              {t("cancel")}
            </Button>
            <p role="status" className="min-h-5 basis-full text-fine font-bold text-danger">
              {problem}
            </p>
          </>
        ) : undefined
      }
    >
      {!look ? (
        <p role="status" className="min-h-5 text-small" />
      ) : (
        <div className="flex flex-col gap-3">
          <p className="max-w-measure text-small text-muted max-md:[@media(height<700px)]:hidden">{t("lead")}</p>
          {starterOutfit && (
            <p className="max-w-measure text-small font-bold">
              {t("starterHint")}{" "}
              <Link href={withReturn(STUDIO_PATH, "passport")} className="link inline-flex min-h-11 items-center">
                {t("starterChange")}
              </Link>
            </p>
          )}
          <div className="grid grid-cols-1 gap-x-5 gap-y-2 md:grid-cols-[auto_minmax(0,1fr)] md:items-start md:gap-y-3">
          <div
            tabIndex={0}
            role="group"
            aria-label={t("frame")}
            onKeyDown={keys}
            style={{ aspectRatio: `${PHOTO_RATIO.width} / ${PHOTO_RATIO.height}` }}
            className="relative isolate mx-auto w-[min(100%,calc(36dvh*5/7))] max-md:[@media(height<700px)]:w-[min(100%,calc(28dvh*5/7))] shrink-0 overflow-hidden md:col-start-1 md:row-span-2 md:row-start-1 md:mx-0 md:w-[min(18rem,calc(56dvh*5/7))] rounded-tile border-[3px] border-paper outline-offset-2 focus-visible:outline-[3px] focus-visible:outline-focus"
          >
            <PhotoBackdrop id={background} className="absolute inset-0 -z-10 size-full" />
            <CharacterStage
              ref={handle}
              look={look}
              label={t("frame")}
              motion={motion}
              autoRotate={autoRotate && !frozen}
              frozen={frozen}
              pan
              touchAction="none"
              notes={false}
              onStatus={setStatus}
              onClipFailed={(id) => setUnavailable((now) => new Set(now).add(id))}
              onAutoRotateStop={stopRotation}
              className="absolute inset-0 h-full"
            />
            {CORNERS.map((corner) => (
              <span key={corner} aria-hidden className={`pointer-events-none absolute size-9 border-paper ${corner}`} />
            ))}
            {status !== "ready" && (
              <p role="status" className="pointer-events-none absolute inset-0 grid place-items-center px-4 text-center font-display text-small font-extrabold text-ink">
                {status === "failed" ? t("unavailable") : "…"}
              </p>
            )}
          </div>
          <div className="mx-auto w-[min(100%,26rem)] md:hidden">
            <PhotoBackgroundPicker value={background} onChange={chooseBackground} />
          </div>
          <div className="mx-auto flex w-[min(100%,26rem)] flex-col gap-3 md:col-start-2 md:row-start-1 md:row-span-2 md:mx-0 md:min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {index && (
                <ActionPicker index={index} value={pose} unavailable={unavailable} onChange={pick} className="min-w-0 flex-1" />
              )}
              <button
                type="button"
                aria-pressed={frozen}
                title={t("freezeHint")}
                onClick={freeze}
                className={stageButton(frozen, "w-auto gap-1.5 px-4 font-display text-small font-extrabold")}
              >
                {frozen ? <Play aria-hidden className="size-4" strokeWidth={2.5} /> : <Pause aria-hidden className="size-4" strokeWidth={2.5} />}
                {frozen ? t("unfreeze") : t("freeze")}
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="group" aria-label={view("label")} className="flex items-center gap-1.5">
                <button type="button" aria-label={view("zoomOut")} onClick={() => handle.current?.zoom(-1)} className={stageButton()}>
                  <Minus aria-hidden className="size-4" strokeWidth={2.5} />
                </button>
                <button type="button" aria-label={view("zoomIn")} onClick={() => handle.current?.zoom(1)} className={stageButton()}>
                  <Plus aria-hidden className="size-4" strokeWidth={2.5} />
                </button>
                <button
                  type="button"
                  aria-label={view("resetView")}
                  title={view("resetView")}
                  onClick={() => {
                    handle.current?.resetView();
                    stopRotation();
                  }}
                  className={stageButton()}
                >
                  <RotateCcw aria-hidden className="size-4" strokeWidth={2.5} />
                </button>
              </div>
              <div role="group" aria-label={t("move")} className="flex items-center gap-1.5">
                <button type="button" aria-label={t("left")} onClick={() => move(1, 0)} className={stageButton()}>
                  <ArrowLeft aria-hidden className="size-4" strokeWidth={2.5} />
                </button>
                <button type="button" aria-label={t("up")} onClick={() => move(0, -1)} className={stageButton()}>
                  <ArrowUp aria-hidden className="size-4" strokeWidth={2.5} />
                </button>
                <button type="button" aria-label={t("down")} onClick={() => move(0, 1)} className={stageButton()}>
                  <ArrowDown aria-hidden className="size-4" strokeWidth={2.5} />
                </button>
                <button type="button" aria-label={t("right")} onClick={() => move(-1, 0)} className={stageButton()}>
                  <ArrowRight aria-hidden className="size-4" strokeWidth={2.5} />
                </button>
              </div>
            </div>
            <p className="text-fine text-muted">{t("keys")}</p>
            <div className="hidden md:block">
              <PhotoBackgroundPicker value={background} onChange={chooseBackground} />
            </div>
          </div>
          </div>
        </div>
      )}
    </StudioDialog>
  );
}
