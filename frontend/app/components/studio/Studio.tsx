"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  Suspense,
  useState,
  useSyncExternalStore,
} from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Bookmark, Check, Share2, Shirt, Undo } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCharacterActions } from "@/app/components/character/actions-store";
import { readCharacter, setCharacter, useCharacter } from "@/app/components/character/character-store";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import type { Wardrobe } from "@/app/components/character/PiecePicker";
import { useSavedLooks } from "@/app/components/character/saved-looks-store";
import {
  BACKDROPS,
  updatePrefs,
  useStudioPrefs,
  type StudioPrefs,
} from "@/app/components/character/studio-prefs-store";
import type { StageHandle, StageQuality } from "@/app/components/model/CharacterStage";
import type { CameraPreset, Motion } from "@/app/components/model/character-scene";
import { Button, IconTile, buttonClasses } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import {
  fullSearch,
  isPackedStudioLink,
  isPoseId,
  knownPicks,
  linkHasUnknownParts,
  resolveOutfit,
  sameLook,
  studioLinkParams,
  type CharacterManifest,
} from "@/lib/character";
import { actionName, findAction, isMenuAction, resolveAction } from "@/lib/character-actions";
import { cn } from "@/lib/cn";
import type { SavedLook } from "@/lib/saved-looks";
import { studioUrl } from "@/lib/share-text";
import { placeOrSets } from "@/lib/studio-categories";
import { RETURN_PARAM, WEAR_EVENT, studioReturn, withReturn } from "@/lib/studio-return";
import {
  baseOf,
  canApply,
  createStudioState,
  isDraft,
  isTypingTarget,
  reduceStudio,
  shortcutOf,
  titleSource,
  type StudioEvent,
  type StudioState,
} from "@/lib/studio-state";
import type { SetNames } from "@/lib/wardrobe";
import { PieceDetails, SetDetails } from "./DetailsDialog";
import { SaveLookDialog, SavedLooksDialog } from "./SaveLookDialog";
import { StudioReturnBar } from "./StudioReturnBar";
import { cardIconSource } from "./share-card";
import { ShareDialog } from "./ShareDialog";
import {
  makeStudioNames,
  StudioContext,
  type AppearanceTab,
  type StudioDialogName,
  type StudioCategory,
  type StudioValue,
} from "./studio-context";
import { StudioSettings } from "./StudioSettings";
import { StudioStage } from "./StudioStage";
import { StudioToolbar } from "./StudioToolbar";
import { SHARE_EVENT } from "./studio-ui";
import { NoticeChip, SpokenRegion, StudioVoice } from "./studio-voice";
import { ViewControls } from "./ViewControls";
import { WardrobePanel } from "./WardrobePanel";
import { WearingSheet } from "./WearingSheet";

const UidLookDialog = dynamic(() => import("./UidLookDialog"), {
  ssr: false,
  loading: () => <ScanLoading />,
});

const ScanLookDialog = dynamic(() => import("./ScanLookDialog"), {
  ssr: false,
  loading: () => <ScanLoading />,
});

function ScanLoading() {
  const t = useTranslations("studio");
  return (
    <p role="status" className="fixed inset-x-0 bottom-6 z-50 mx-auto w-fit rounded-full border-2 border-line bg-chip px-4 py-2 font-display text-small font-extrabold text-ink">
      {t("loading")}
    </p>
  );
}

const REDUCED = "(prefers-reduced-motion: reduce)";
const LONG_NOTICE = 9000;
const SNAPSHOT = { width: 1120, height: 1260, type: "image/png" };
const STAGE_HEIGHT = "h-[clamp(17rem,55svh,30rem)] md:h-[max(45svh,16rem)] lg:h-auto lg:min-h-0 lg:flex-1";
const STUDIO_GRID =
  "flex flex-col gap-3 md:gap-4 lg:grid lg:h-[clamp(30rem,calc(100svh-18.5rem),54rem)] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-5";

function subscribeReduced(change: () => void): () => void {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

function qualityOf(prefs: StudioPrefs): StageQuality {
  if (prefs.quality === "lite") return { antialias: false, pixelRatioCap: 1, frameCap: 30 };
  if (prefs.quality === "hd") return { antialias: true, pixelRatioCap: 2, frameCap: null };
  const small =
    typeof window !== "undefined" &&
    (window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768);
  return { antialias: true, pixelRatioCap: small ? 1.5 : 2, frameCap: null };
}

export function Studio(props: { wardrobe: Wardrobe; sets: SetNames }) {
  return (
    <Suspense fallback={<StudioWaiting missing={false} />}>
      <StudioSource {...props} />
    </Suspense>
  );
}

function StudioSource({ wardrobe, sets }: { wardrobe: Wardrobe; sets: SetNames }) {
  const source = useCharacterManifest();
  const params = useSearchParams();
  const query = params.toString();
  const search = query ? `?${query}` : "";
  if (source.status === "ready") {
    return (
      <StudioApp key={source.version} manifest={source.manifest} wardrobe={wardrobe} sets={sets} search={search} />
    );
  }
  return <StudioWaiting missing={source.status === "missing"} />;
}

function StudioWaiting({ missing }: { missing: boolean }) {
  const t = useTranslations();
  return (
    <div className={STUDIO_GRID}>
      <div data-backdrop="glow" className={cn("studio-backdrop grid place-items-center rounded-panel", STAGE_HEIGHT, "lg:h-full")}>
        <p role="status" className="inline-flex min-h-10 items-center gap-2.5 rounded-full border-2 border-line bg-chip px-4 font-display text-small font-extrabold text-ink">
          {missing ? t("model.unavailable") : t("studio.loading")}
        </p>
      </div>
      <div aria-hidden className="flex flex-col gap-3">
        <div className="h-12 rounded-full bg-panel" />
        <div className="h-11 rounded-full bg-panel" />
        <div className="flex gap-2 overflow-hidden md:grid md:grid-cols-4 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, at) => (
            <div key={at} className="aspect-[4/5] w-[calc((100%-1rem)/2.4)] flex-none rounded-tile bg-panel md:w-auto" />
          ))}
        </div>
      </div>
    </div>
  );
}

function StudioApp({
  manifest,
  wardrobe,
  sets,
  search: arrivalSearch,
}: {
  manifest: CharacterManifest;
  wardrobe: Wardrobe;
  sets: SetNames;
  search: string;
}) {
  const saved = useCharacter();
  const savedLooks = useSavedLooks();
  const prefs = useStudioPrefs();
  const actions = useCharacterActions();
  const index = actions.status === "ready" ? actions.index : null;
  const reduced = useReducedMotion();
  const [state, dispatch] = useReducer(
    (current: StudioState, event: StudioEvent) => reduceStudio(manifest, current, event),
    null,
    () => createStudioState(manifest, readCharacter(), studioLinkParams(manifest, arrivalSearch)),
  );
  const dirty = useRef(false);
  const stage = useRef<StageHandle | null>(null);
  const backdrop = useRef<HTMLDivElement | null>(null);
  const wardrobePanel = useRef<HTMLDivElement | null>(null);
  const [tab, setTab] = useState<StudioCategory>("sets");
  const [slot, setSlot] = useState("");
  const [sub, setSub] = useState<AppearanceTab>("hair");
  const [dialog, setDialog] = useState<StudioDialogName | null>(null);
  const [preset, setPreset] = useState<CameraPreset>("full");
  const [rotateOverride, setRotateOverride] = useState<boolean | null>(null);
  const [unavailable, setUnavailable] = useState<ReadonlySet<string>>(() => new Set());
  const [voice] = useState(() => new StudioVoice());
  const [linkIssue] = useState(() => linkHasUnknownParts(manifest, arrivalSearch));
  const [packedLink] = useState(() => isPackedStudioLink(arrivalSearch));
  const returnKey = useSearchParams().get(RETURN_PARAM);
  const returnTo = useMemo(() => studioReturn(returnKey), [returnKey]);
  const [applied, setApplied] = useState(false);
  const { announce, notify } = voice;

  const send = useCallback((event: StudioEvent) => {
    dirty.current = true;
    setApplied(false);
    dispatch(event);
  }, []);

  useEffect(() => () => voice.dispose(), [voice]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.studioBar = "";
    return () => {
      delete root.dataset.studioBar;
    };
  }, []);

  useEffect(() => {
    const next = baseOf(manifest, saved);
    if (sameLook(manifest, next.look, state.base)) return;
    dispatch({ type: "rebase", base: next.look, source: next.source });
  }, [manifest, saved, state.base]);

  const pose =
    actions.status === "missing"
      ? null
      : index
        ? isMenuAction(index, state.action)
          ? state.action
          : null
        : isPoseId(state.action)
          ? state.action
          : null;
  const search = fullSearch(manifest, state.look, pose);

  useEffect(() => {
    if (!dirty.current) return;
    const url = new URL(window.location.href);
    url.search = withReturn(search, returnTo?.key);
    if (url.href === window.location.href) return;
    window.history.replaceState(window.history.state, "", url);
    window.dispatchEvent(new Event(WEAR_EVENT));
  }, [search, returnTo]);


  useEffect(() => {
    const open = () => setDialog({ name: "share" });
    window.addEventListener(SHARE_EVENT, open);
    return () => window.removeEventListener(SHARE_EVENT, open);
  }, []);

  const translate = useTranslations("studio");
  const activeLocale = useLocale() as Locale;
  const { t, locale, pieceLabel, setLabel } = makeStudioNames(translate, activeLocale, manifest, wardrobe, sets);

  const canUndo = state.past.length > 0;
  const canRedo = state.future.length > 0;
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      const command = shortcutOf(event);
      if (!command || isTypingTarget(event.target) || dialog) return;
      if (command === "undo" ? !canUndo : !canRedo) return;
      event.preventDefault();
      send({ type: command });
      announce(t(command === "undo" ? "a11y.undid" : "a11y.redid"));
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [send, announce, dialog, t, canUndo, canRedo]);

  const badPose = index !== null && state.action !== null && !isMenuAction(index, state.action);
  const linkChecked = useRef(false);
  useEffect(() => {
    if (linkChecked.current || (index === null && actions.status !== "missing")) return;
    linkChecked.current = true;
    if (!linkIssue && !badPose) return;
    if (badPose) dispatch({ type: "action", id: null });
    const discard = packedLink && badPose;
    if (discard) dispatch({ type: "reset" });
    dirty.current = true;
    const url = new URL(window.location.href);
    url.search = withReturn(
      !discard && isDraft(manifest, state) ? fullSearch(manifest, state.look, null) : "",
      returnTo?.key,
    );
    window.history.replaceState(window.history.state, "", url);
    window.dispatchEvent(new Event(WEAR_EVENT));
    voice.notify(t("badLink"), LONG_NOTICE);
  }, [index, actions.status, linkIssue, badPose, packedLink, manifest, state, voice, t, returnTo]);

  const outfit = useMemo(() => resolveOutfit(manifest, state.look), [manifest, state.look]);
  const worn = useMemo(() => outfit.worn.map((entry) => entry.piece), [outfit]);

  const resolved = index ? resolveAction(index, worn, state.action) : null;
  const clipId = resolved?.clip?.id ?? null;
  const clipBroken = clipId ? unavailable.has(clipId) : false;
  const playing = Boolean(resolved?.clip) && !clipBroken && !reduced;
  const motion = useMemo<Motion | null>(
    () =>
      resolved
        ? {
            clip: clipBroken ? null : resolved.clip,
            rest: resolved.rest && !unavailable.has(resolved.rest.id) ? resolved.rest : null,
            still: resolved.still,
            handheldVisible: resolved.handheldVisible,
            playing,
          }
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [index, clipId, clipBroken, playing, resolved?.handheldVisible, resolved?.still, resolved?.rest?.id, unavailable],
  );

  const source = titleSource(manifest, state, savedLooks);
  const title =
    source.kind === "set"
      ? (() => {
          const set = manifest.sets.find((entry) => entry.slug === source.slug);
          return set ? setLabel(set) : t("customLook");
        })()
      : source.kind === "saved"
        ? (savedLooks.find((entry) => entry.id === source.id)?.name ?? t("customLook"))
        : t("customLook");
  const actionLabel =
    index && isMenuAction(index, state.action) ? actionName(findAction(index, state.action)!, locale) : "";
  const stageLabel = t("a11y.stage", {
    name: title,
    pieces: new Intl.ListFormat(locale, { type: "conjunction" }).format(worn.map(pieceLabel)),
    action: actionLabel,
  });

  const autoRotate = !reduced && (rotateOverride ?? prefs.autoRotate ?? false);
  const quality = useMemo(() => qualityOf(prefs), [prefs]);
  const draft = isDraft(manifest, state);
  const applicable = saved ? canApply(manifest, state.look, saved) : draft;

  const goTo = useCallback(
    (target: string) => {
      const place = placeOrSets(manifest, target);
      setTab(place.category);
      if (place.sub) setSub(place.sub);
      else if (place.slot) setSlot(place.slot);
      window.requestAnimationFrame(() =>
        wardrobePanel.current?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" }),
      );
    },
    [manifest, reduced],
  );

  const value = useMemo<StudioValue>(
    () => ({
      manifest,
      wardrobe,
      sets,
      state,
      send,
      saved,
      prefs,
      index,
      worn,
      openDialog: setDialog,
      goTo,
      announce,
    }),
    [manifest, wardrobe, sets, state, send, saved, prefs, index, worn, goTo, announce],
  );

  const random = () => {
    send({ type: "random", seed: Math.random(), keepFeatures: prefs.setFeatures === "mine" });
  };
  const apply = () => {
    setCharacter(state.look);
    dispatch({ type: "applied" });
    setApplied(true);
  };
  const loadSaved = (entry: SavedLook) => {
    send({ type: "load", look: entry.look, source: { kind: "saved", id: entry.id } });
    send({ type: "action", id: entry.pose ?? null });
    announce(t("a11y.nowWearing", { name: entry.name }));
    setDialog(null);
  };
  const clipFailed = (id: string) => {
    setUnavailable((known) => new Set([...known, id]));
    if (state.action === id) dispatch({ type: "action", id: null });
    notify(t("actions.unavailable"));
  };
  const cycleBackdrop = () => {
    const at = BACKDROPS.indexOf(prefs.backdrop);
    updatePrefs({ backdrop: BACKDROPS[(at + 1) % BACKDROPS.length] });
  };
  const resetView = () => {
    setPreset("full");
    stage.current?.resetView();
  };
  const shareUrl = studioUrl(locale, search);
  const chosenIds = new Set(Object.values(knownPicks(manifest, state.look.pieces)));
  const clothes = worn.filter(
    (piece) => chosenIds.has(piece.id) && !manifest.slots.find((entry) => entry.id === piece.slot)?.bodyLook,
  );
  const cardPieces = clothes.map((piece) => ({
    name: pieceLabel(piece),
    icon: cardIconSource(wardrobe[piece.id]?.icon),
  }));
  const preview = clothes.slice(0, 3);
  const close = () => setDialog(null);

  const titleChip = (
    <p className="pointer-events-none max-w-full truncate rounded-full border-2 border-line bg-chip px-3.5 py-1 font-display text-small font-extrabold text-ink sm:text-lead">
      {title}
    </p>
  );

  const stageWrap = cn(
    "z-20 md:-mx-[1.625rem] md:bg-sheet md:px-[1.625rem] md:pt-1 md:pb-2 md:max-lg:sticky md:max-lg:top-(--spacing-header)",
    "lg:static lg:mx-0 lg:flex lg:min-h-0 lg:flex-col lg:gap-2.5 lg:bg-transparent lg:p-0",
  );

  return (
    <StudioContext.Provider value={value}>
      <div className="flex flex-col gap-3 max-lg:pb-20 lg:gap-4">
        <StudioReturnBar target={returnTo} applied={applied} />
        <div className={STUDIO_GRID}>
          <div className={stageWrap}>
            <StudioToolbar
              savedCount={savedLooks.length}
              unavailable={unavailable}
              onRandom={random}
              className="max-lg:hidden"
            />
            <StudioStage
              look={state.look}
              motion={motion}
              quality={quality}
              cameraPreset={preset}
              autoRotate={autoRotate}
              backdrop={prefs.backdrop}
              label={stageLabel}
              handle={stage}
              backdropRef={backdrop}
              onClipFailed={clipFailed}
              onAutoRotateStop={() => setRotateOverride(false)}
              onResetView={resetView}
              className={cn(STAGE_HEIGHT, "w-full")}
              top={
                <>
                  <div className="absolute inset-x-2 top-2 lg:hidden">
                    <StudioToolbar savedCount={savedLooks.length} unavailable={unavailable} onRandom={random} />
                  </div>
                  <div className="absolute top-3 left-3 max-w-[calc(100%-5rem)] max-lg:hidden">{titleChip}</div>
                </>
              }
              bottom={
                <>
                  <div className="absolute bottom-2 left-2 max-w-[calc(100%-4.5rem)] lg:hidden">{titleChip}</div>
                  <ViewControls
                    preset={preset}
                    autoRotate={autoRotate}
                    canRotate={!reduced}
                    backdropName={t(`backdrops.${prefs.backdrop}`)}
                    onPreset={(next) => {
                      setPreset(next);
                      if (next === "close") setRotateOverride(false);
                    }}
                    onAutoRotate={(on) => {
                      setRotateOverride(on);
                      updatePrefs({ autoRotate: on });
                    }}
                    onReset={resetView}
                    onZoom={(steps) => stage.current?.zoom(steps)}
                    onBackdrop={cycleBackdrop}
                    onSettings={() => setDialog({ name: "settings" })}
                    className="absolute right-2 bottom-2 lg:right-3 lg:bottom-3"
                  />
                  <NoticeChip
                    voice={voice}
                    className="pointer-events-none absolute inset-x-14 top-16 flex justify-center lg:inset-x-auto lg:top-auto lg:bottom-3 lg:left-3 lg:max-w-[min(26rem,calc(100%-5rem))] lg:justify-start"
                  />
                </>
              }
            />
          </div>
          <WardrobePanel
            tab={tab}
            onTab={setTab}
            slot={slot}
            onSlot={setSlot}
            sub={sub}
            onSub={setSub}
            panelRef={wardrobePanel}
            className="lg:min-h-0"
          />
        </div>

        <div className="flex items-center gap-2 rounded-panel border-[3px] border-sheet-border bg-panel p-2 max-lg:fixed max-lg:inset-x-3 max-lg:bottom-[calc(var(--spacing-tabbar)+env(safe-area-inset-bottom)+0.5rem)] max-lg:z-30 max-lg:shadow-[0_6px_0_var(--edge)] sm:max-lg:inset-x-6 lg:border-0 lg:p-2.5">
          <button
            type="button"
            onClick={() => setDialog({ name: "wearing" })}
            className="inline-flex min-h-11 min-w-0 cursor-pointer items-center gap-2 rounded-full border-2 border-line bg-chip py-1 pr-4 pl-1.5 font-display text-small font-extrabold text-ink transition-colors duration-150 hover:border-line-strong max-sm:pl-3"
          >
            <span aria-hidden className="flex -space-x-3 max-sm:hidden">
              {preview.map((piece) => (
                <IconTile
                  key={piece.id}
                  entity={{ id: piece.ref, kind: "clothing", icon: wardrobe[piece.id]?.icon }}
                  size="xs"
                  className="border-chip"
                />
              ))}
            </span>
            <Shirt aria-hidden className="size-5 flex-none sm:hidden" strokeWidth={2.25} />
            <span className="truncate">{t("wearingCount", { count: clothes.length })}</span>
          </button>
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            {draft && (
              <button
                type="button"
                onClick={() => {
                  send({ type: "discard" });
                  announce(t("a11y.discarded"));
                }}
                className={cn(buttonClasses({ variant: "quiet" }), "max-md:hidden")}
              >
                <Undo aria-hidden className="size-4" strokeWidth={2.5} />
                {t("draft.discard")}
              </button>
            )}
            <button
              type="button"
              aria-label={t("save.button")}
              title={t("save.button")}
              onClick={() => setDialog({ name: "save" })}
              className={cn(buttonClasses({ variant: "secondary" }), "max-sm:size-11 max-sm:px-0")}
            >
              <Bookmark aria-hidden className="size-4" strokeWidth={2.5} />
              <span className="max-sm:sr-only">{t("save.button")}</span>
            </button>
            <button
              type="button"
              aria-label={t("share.button")}
              title={t("share.button")}
              onClick={() => setDialog({ name: "share" })}
              className={cn(buttonClasses({ variant: "secondary" }), "max-sm:size-11 max-sm:px-0")}
            >
              <Share2 aria-hidden className="size-4" strokeWidth={2.5} />
              <span className="max-sm:sr-only">{t("share.button")}</span>
            </button>
            <Button disabled={!applicable} onClick={apply} className="max-sm:px-3.5">
              {saved && !applicable && <Check aria-hidden className="size-4" strokeWidth={3} />}
              <span className="sm:hidden">{t("draft.applyShort")}</span>
              <span className="max-sm:hidden">{t("draft.apply")}</span>
            </Button>
          </div>
        </div>
        <SpokenRegion voice={voice} />
      </div>

      {dialog?.name === "wearing" && <WearingSheet onClose={close} />}
      {dialog?.name === "settings" && <StudioSettings onClose={close} />}
      {dialog?.name === "set" && <SetDetails slug={dialog.slug} onClose={close} />}
      {dialog?.name === "piece" && <PieceDetails id={dialog.id} onClose={close} />}
      {dialog?.name === "save" && (
        <SaveLookDialog
          title={title}
          pose={pose}
          onClose={close}
          onSaved={(entry) => {
            dispatch({ type: "load", look: state.look, source: { kind: "saved", id: entry.id } });
            notify(t("save.done"));
          }}
        />
      )}
      {dialog?.name === "scan" && <ScanLookDialog onClose={close} />}
      {dialog?.name === "uid" && <UidLookDialog onClose={close} />}
      {dialog?.name === "saved" && <SavedLooksDialog looks={savedLooks} onLoad={loadSaved} onClose={close} />}
      {dialog?.name === "share" && (
        <ShareDialog
          title={title}
          url={shareUrl}
          pieces={cardPieces}
          snapshot={() => stage.current?.snapshot(SNAPSHOT) ?? null}
          backdrop={backdrop}
          onClose={close}
        />
      )}
    </StudioContext.Provider>
  );
}
