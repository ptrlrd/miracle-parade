"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useCharacterActions } from "@/app/components/character/actions-store";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { CharacterStage, type DressedState, type StageHandle, type StageStatus } from "@/app/components/model/CharacterStage";
import { useNeighborScene, usePhotoMotion } from "@/app/components/tools/photo-scene";
import type { Look } from "@/lib/character";
import type { PhotoView } from "@/lib/photo-view";
import { DEFAULT_PORTRAIT_RECIPE } from "@/lib/anonymous-passport";
import { FIGURE_SIZE } from "@/lib/passport-composite";
import { hasFigure } from "@/lib/passport-photo";
import { CARD_FIGURE_VIEW, NEIGHBOR_FIGURE_VIEW, poseReady, stillMotion } from "@/lib/passport-still";

const NO_CLIPS: ReadonlySet<string> = new Set();
const SETTLE_MS = 700;

function pause(ms: number): Promise<void> {
  return new Promise((done) => window.setTimeout(done, ms));
}

const CLIP_PATIENCE = 12_000;
const POLL = 60;

export function CharacterShot({
  look,
  who = null,
  pose = null,
  view = null,
  at = null,
  onFigure,
}: {
  look: Look;
  who?: string | null;
  pose?: string | null;
  view?: PhotoView | null;
  at?: number | null;
  onFigure: (figure: string | null) => void;
}) {
  const neighbor = who !== null;
  const scene = useNeighborScene(who);
  const source = useCharacterManifest(!neighbor);
  const manifest = neighbor ? scene.manifest : source.status === "ready" ? source.manifest : null;
  const actions = useCharacterActions(!neighbor);
  const index = neighbor ? scene.index : actions.status === "ready" ? actions.index : null;
  const handle = useRef<StageHandle>(null);
  const [status, setStatus] = useState<StageStatus>("loading");
  const [dressed, setDressed] = useState<DressedState | null>(null);
  const { motion, clipId } = usePhotoMotion(
    manifest,
    look,
    index,
    neighbor ? pose : DEFAULT_PORTRAIT_RECIPE.pose,
    NO_CLIPS,
  );
  const still = useMemo(() => stillMotion(motion), [motion]);
  const moment = neighbor && pose !== null && at !== null && clipId !== null;
  const lost = neighbor
    ? scene.missing || status === "failed"
    : source.status === "missing" || actions.status === "missing" || status === "failed";
  const incomplete = neighbor && dressed !== null && (dressed.worn === 0 || dressed.lost > 0);
  const posed = moment
    ? status === "ready" && motion !== null
    : neighbor && index === null
      ? status === "ready"
      : poseReady(status, still);
  const settled = posed && !incomplete && (!neighbor || dressed !== null);
  const wanted = neighbor ? (view ?? NEIGHBOR_FIGURE_VIEW) : CARD_FIGURE_VIEW;

  useEffect(() => {
    if (lost || incomplete) onFigure(null);
  }, [lost, incomplete, onFigure]);

  useEffect(() => {
    if (!settled) return;
    let live = true;
    async function run() {
      const stage = handle.current;
      if (!stage) return;
      if (moment) {
        const until = Date.now() + CLIP_PATIENCE;
        while (live && stage.playingClip() !== clipId) {
          if (Date.now() > until) {
            onFigure(null);
            return;
          }
          await pause(POLL);
        }
        if (!live) return;
        if (!stage.seek(at as number)) {
          onFigure(null);
          return;
        }
      }
      stage.showView(wanted);
      await pause(SETTLE_MS);
      if (!live) return;
      const figure = stage.snapshot({ width: FIGURE_SIZE.width, height: FIGURE_SIZE.height, type: "image/png" });
      if (!figure) {
        onFigure(null);
        return;
      }
      try {
        const covered = await hasFigure(figure);
        if (live) onFigure(covered ? figure : null);
      } catch {
        if (live) onFigure(null);
      }
    }
    void run();
    return () => {
      live = false;
    };
  }, [settled, moment, clipId, at, wanted, still, onFigure]);

  if (lost) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed top-0 -left-[10000px] h-[246px] w-44">
      {manifest && (still || neighbor) && (
        <CharacterStage
          ref={handle}
          look={look}
          label=""
          motion={moment ? motion : still}
          autoRotate={false}
          frozen
          notes={false}
          source={neighbor ? scene.source : undefined}
          neverBare={neighbor}
          trimTail={neighbor}
          onDressed={setDressed}
          onStatus={setStatus}
          className="absolute inset-0 h-full"
        />
      )}
    </div>
  );
}
