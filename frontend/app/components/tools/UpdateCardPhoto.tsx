"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCharacterActions } from "@/app/components/character/actions-store";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { CharacterStage, type DressedState, type StageHandle, type StageStatus } from "@/app/components/model/CharacterStage";
import { useNeighborName } from "@/app/components/passport/use-neighbor-name";
import { PhotoBackdrop } from "@/app/components/tools/PhotoBackdrop";
import { useNeighborScene, usePhotoLook, usePhotoMotion } from "@/app/components/tools/photo-scene";
import { Button } from "@/app/components/ui";
import type { Look } from "@/lib/character";
import { ApiError, editorApi } from "@/lib/editor-api";
import {
  PHOTO_SIZE,
  announcePhotoChange,
  blobBase64,
  composePhoto,
  hasFigure,
} from "@/lib/passport-photo";
import { recipeBackground, recipeNeighbor, type PhotoRecipe } from "@/lib/passport-recipe";

export type Reason = "load" | "pose" | "pieces" | "blank" | "off" | "limit" | "failed";

const PREVIEW = { width: 100, height: 140 } as const;
const CLIP_PATIENCE = 12_000;
const WHOLE_PATIENCE = 60_000;
const POLL = 60;

function pause(ms: number): Promise<void> {
  return new Promise((done) => window.setTimeout(done, ms));
}

function frames(count: number): Promise<void> {
  return new Promise((done) => {
    const step = (left: number) => window.requestAnimationFrame(() => (left <= 1 ? done() : step(left - 1)));
    step(count);
  });
}

export type PhotoUpload = (data: string, recipe: PhotoRecipe) => Promise<string>;

const uploadToAccount: PhotoUpload = async (data, recipe) =>
  (await editorApi.setPassportPhoto(data, recipe)).photo;

export function PhotoRetake({
  recipe,
  onDone,
  onFail,
  look: given = null,
  upload = uploadToAccount,
}: {
  recipe: PhotoRecipe;
  onDone: (photo: string) => void;
  onFail: (reason: Reason) => void;
  look?: Look | null;
  upload?: PhotoUpload;
}) {
  const t = useTranslations("marketBoard.card.photo");
  const neighbor = recipeNeighbor(recipe);
  const scene = useNeighborScene(neighbor?.who ?? null);
  const source = useCharacterManifest(neighbor === null);
  const manifest = neighbor ? scene.manifest : source.status === "ready" ? source.manifest : null;
  const actions = useCharacterActions(neighbor === null);
  const index = neighbor ? scene.index : actions.status === "ready" ? actions.index : null;
  const handle = useRef<StageHandle>(null);
  const [status, setStatus] = useState<StageStatus>("loading");
  const [dressed, setDressed] = useState<DressedState | null>(null);
  const [unavailable, setUnavailable] = useState<ReadonlySet<string>>(new Set());
  const { look: own } = usePhotoLook(manifest, given !== null || neighbor !== null);
  const look = neighbor ? (scene.source ? neighbor.look : null) : (given ?? own);
  const { motion, resolved, clipBroken } = usePhotoMotion(manifest, look, index, recipe.pose, unavailable);
  const started = useRef(false);
  const ended = useRef(false);
  const callbacks = useRef({ onDone, onFail });

  useEffect(() => {
    callbacks.current = { onDone, onFail };
  });

  const end = useCallback((reason: Reason | null, photo = "") => {
    if (ended.current) return;
    ended.current = true;
    if (reason) callbacks.current.onFail(reason);
    else callbacks.current.onDone(photo);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => end("load"), WHOLE_PATIENCE);
    return () => window.clearTimeout(timer);
  }, [end]);

  const lost = neighbor
    ? scene.missing || status === "failed"
    : source.status === "missing" || actions.status === "missing" || status === "failed";
  const poseGone = Boolean(
    (index || (neighbor && recipe.pose !== null)) &&
      (clipBroken || (recipe.pose !== null && resolved?.clip?.id !== recipe.pose)),
  );

  useEffect(() => {
    if (lost) end("load");
    else if (poseGone) end("pose");
  }, [end, lost, poseGone]);

  const ready = Boolean(
    manifest && look && (neighbor || (index && motion)) && status === "ready" && dressed && !poseGone,
  );

  useEffect(() => {
    if (!ready || started.current || !dressed) return;
    started.current = true;
    const state = dressed;
    const stage = handle.current;
    const clip = resolved?.clip ?? null;

    async function run() {
      if (!stage) return end("load");
      if (state.worn === 0 || state.lost > 0) return end("pieces");
      if (clip) {
        const until = Date.now() + CLIP_PATIENCE;
        while (stage.playingClip() !== clip.id) {
          if (Date.now() > until) return end("load");
          await pause(POLL);
        }
        if (!stage.seek(recipe.at)) return end("load");
      }
      if (!stage.showView(recipe.view)) return end("load");
      await frames(2);
      const figure = stage.snapshot({ width: PHOTO_SIZE.width, height: PHOTO_SIZE.height, type: "image/png" });
      if (!figure || !(await hasFigure(figure))) return end("blank");
      const picture = await composePhoto(figure, recipeBackground(recipe));
      if (ended.current) return;
      const photo = await upload(await blobBase64(picture), recipe);
      announcePhotoChange();
      end(null, photo);
    }

    run().catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 503) end("off");
      else if (error instanceof ApiError && error.status === 429) end("limit");
      else end("failed");
    });
  }, [end, ready, dressed, resolved, recipe, upload]);

  return (
    <div role="status" className="order-last flex basis-full items-center gap-3">
      {look && (
        <div
          style={{ width: PREVIEW.width, height: PREVIEW.height }}
          className="relative isolate shrink-0 overflow-hidden rounded-ctl border-2 border-line"
        >
          <PhotoBackdrop id={recipeBackground(recipe)} className="absolute inset-0 z-under size-full" />
          <CharacterStage
            ref={handle}
            look={look}
            label={t("updating")}
            motion={motion}
            autoRotate={false}
            frozen
            notes={false}
            source={neighbor ? scene.source : undefined}
            neverBare={neighbor !== null}
            trimTail={neighbor !== null}
            onStatus={setStatus}
            onDressed={setDressed}
            onClipFailed={(id) => setUnavailable((now) => new Set(now).add(id))}
            className="absolute inset-0 h-full"
          />
        </div>
      )}
      <p className="text-fine font-bold text-muted">{t("updating")}</p>
    </div>
  );
}

export function UpdateCardPhoto({
  recipe,
  onUpdated,
  onWorking,
  disabled = false,
  className,
}: {
  recipe: PhotoRecipe;
  onUpdated: (photo: string) => void;
  onWorking?: (working: boolean) => void;
  disabled?: boolean;
  className?: string;
}) {
  const t = useTranslations("marketBoard.card.photo");
  const who = recipeNeighbor(recipe)?.who ?? null;
  const name = useNeighborName(who);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState<{ reason: Reason | null } | null>(null);
  const locked = useRef(false);

  const start = () => {
    if (locked.current) return;
    locked.current = true;
    setMessage(null);
    setWorking(true);
    onWorking?.(true);
  };

  const finish = (reason: Reason | null, photo = "") => {
    locked.current = false;
    setWorking(false);
    onWorking?.(false);
    setMessage({ reason });
    if (!reason) onUpdated(photo);
  };

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        className={className ?? "min-h-11!"}
        disabled={working || disabled}
        title={who ? t("updateHintNeighbor", { name }) : t("updateHint")}
        onClick={start}
      >
        <RefreshCw aria-hidden className="size-4" strokeWidth={2.5} />
        {working ? t("updating") : t("update")}
      </Button>
      {working && <PhotoRetake recipe={recipe} onDone={(photo) => finish(null, photo)} onFail={(reason) => finish(reason)} />}
      {message && (
        <p
          role={message.reason ? "alert" : "status"}
          className={
            message.reason
              ? "order-last basis-full text-fine font-bold text-danger"
              : "order-last basis-full text-fine font-bold"
          }
        >
          {message.reason ? t(`updateProblem.${message.reason}`) : t("updated")}
        </p>
      )}
    </>
  );
}
