"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Bookmark, Image as Picture, PersonStanding, Share2, Shirt, type LucideIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { CHARACTER_URL } from "@/app/components/character/manifest-store";
import type { Wardrobe } from "@/app/components/character/PiecePicker";
import { useSavedLooks } from "@/app/components/character/saved-looks-store";
import {
  updatePrefs,
  useStudioPrefs,
  type StudioPrefs,
} from "@/app/components/character/studio-prefs-store";
import type { DressedState, StageHandle, StageQuality, StageSource, StageStatus } from "@/app/components/model/CharacterStage";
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
  type Look,
} from "@/lib/character";
import {
  actionName,
  findAction,
  isMenuAction,
  resolveAction,
  restrictPose,
  type AnimIndex,
} from "@/lib/character-actions";
import { cn } from "@/lib/cn";
import { DRESSUP_URL, withWho, type DressPerson } from "@/lib/dress-characters";
import type { SavedLook } from "@/lib/saved-looks";
import { dressedSlot, isQuickChange, showOffFor } from "@/lib/show-off";
import { studioUrl } from "@/lib/share-text";
import { NO_OFFERS, type PieceOffers } from "@/lib/piece-offers";
import { studioHint } from "@/lib/studio-hint";
import { studioPolicy } from "@/lib/studio-policy";
import { memoryKey, recall, remember, studioMemory } from "@/lib/studio-memory";
import { RETURN_PARAM, WEAR_EVENT, studioReturn, withReturn } from "@/lib/studio-return";
import {
  baseOf,
  cameOff,
  canApply,
  createStudioState,
  isDraft,
  isTypingTarget,
  newlyChosen,
  reduceStudio,
  shortcutOf,
  titleSource,
  toggleEvent,
  type StudioEvent,
  type StudioState,
  type ToggleTarget,
} from "@/lib/studio-state";
import type { SetNames } from "@/lib/wardrobe";
import { BackgroundPanel } from "./BackgroundPanel";
import { PieceDetails, SetDetails } from "./DetailsDialog";
import { MoreMenu, type StageView } from "./MoreMenu";
import { PassportButton, usePassportPortrait } from "./PassportPortraitAction";
import { PosePanel, poseGroups } from "./PosePanel";
import { readViewParam, stageViewOf } from "@/lib/passport-view";
import { SaveLookDialog, SavedLooksDialog } from "./SaveLookDialog";
import { StudioReturnBar } from "./StudioReturnBar";
import { cardIconSource } from "./share-card";
import { ShareDialog } from "./ShareDialog";
import {
  makeStudioNames,
  StudioContext,
  type StudioDialogName,
  type StudioCategory,
  type StudioValue,
} from "./studio-context";
import { useStageBackground, useStageSize } from "./stage-background";
import { useStagePanel } from "./stage-panel";
import { StudioSettings } from "./StudioSettings";
import { StudioStage } from "./StudioStage";
import { StudioToolbar } from "./StudioToolbar";
import { ICON, ICON_STROKE, useOnline, useReducedMotion } from "./studio-ui";
import { NoticeChip, SpokenRegion, StudioVoice } from "./studio-voice";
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
    <p role="status" className="fixed inset-x-0 bottom-6 z-notice mx-auto w-fit rounded-ctl border border-line-strong bg-chip px-4 py-2 font-display text-small font-extrabold text-ink">
      {t("loading")}
    </p>
  );
}

const LONG_NOTICE = 9000;
const SNAPSHOT = { width: 1120, height: 1260, type: "image/png" };
function qualityOf(prefs: StudioPrefs): StageQuality {
  if (prefs.quality === "lite") return { antialias: false, pixelRatioCap: 1, frameCap: 30 };
  if (prefs.quality === "hd") return { antialias: true, pixelRatioCap: 2, frameCap: null };
  const small =
    typeof window !== "undefined" &&
    (window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768);
  return { antialias: true, pixelRatioCap: small ? 1.5 : 2, frameCap: null };
}

function StageTip({ children }: { children: ReactNode }) {
  return (
    <p className="max-w-full rounded-ctl border border-line-strong bg-chip px-3 py-1.5 text-center text-fine font-bold text-balance text-ink">
      {children}
    </p>
  );
}

function PanelButton({
  icon: Icon,
  open,
  panelId,
  onClick,
  className,
  children,
}: {
  icon: LucideIcon;
  open: boolean;
  panelId: string;
  onClick: (button: HTMLButtonElement) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={open ? panelId : undefined}
      onClick={(event) => onClick(event.currentTarget)}
      className={cn(
        "inline-flex h-11 min-w-0 cursor-pointer items-center gap-1.5 rounded-ctl border-2 px-2.5 font-display text-small font-extrabold transition-colors duration-150",
        open ? "border-line bg-pick text-pick-ink" : "border-line bg-chip text-ink hover:border-line-strong",
        className,
      )}
    >
      <Icon aria-hidden className={cn(ICON, "flex-none max-sm:hidden")} strokeWidth={ICON_STROKE} />
      <span className="truncate">{children}</span>
    </button>
  );
}

export function StudioApp({
  manifest,
  wardrobe,
  sets,
  offers = NO_OFFERS,
  picker,
  search: arrivalSearch,
  person,
  saved,
  index,
  actionsMissing,
  unknownWho,
  onApply,
}: {
  manifest: CharacterManifest;
  wardrobe: Wardrobe;
  sets: SetNames;
  offers?: PieceOffers;
  picker: ReactNode;
  search: string;
  person: DressPerson | null;
  saved: Look | null;
  index: AnimIndex | null;
  actionsMissing: boolean;
  unknownWho: boolean;
  onApply: ((look: Look) => void) | null;
}) {
  const policy = useMemo(() => studioPolicy(person), [person]);
  const slug = person?.slug ?? null;
  const savedLooks = useSavedLooks(policy.savedLooksKey);
  const prefs = useStudioPrefs();
  const reduced = useReducedMotion();
  const dirty = useRef(false);
  const [state, dispatch] = useReducer(
    (current: StudioState, event: StudioEvent) => reduceStudio(manifest, current, event),
    null,
    () => {
      const link = studioLinkParams(manifest, arrivalSearch);
      const fresh = createStudioState(manifest, saved, { ...link, pose: restrictPose(manifest, person !== null, link.pose) });
      if (link.present) return fresh;
      return recall(studioMemory, memoryKey(slug), fresh);
    },
  );
  const [restored] = useState(
    () => !studioLinkParams(manifest, arrivalSearch).present && studioMemory.has(memoryKey(slug)),
  );
  const stage = useRef<StageHandle | null>(null);
  const backdrop = useRef<HTMLDivElement | null>(null);
  const wearingButton = useRef<HTMLButtonElement | null>(null);
  const [tab, setTab] = useState<StudioCategory>("sets");
  const [searching, setSearching] = useState(false);
  const shell = useRef<HTMLDivElement | null>(null);
  const [stageStatus, setStageStatus] = useState<StageStatus>("loading");
  const stageReady = stageStatus === "ready";
  const [dialog, setDialog] = useState<StudioDialogName | null>(null);
  const { id: panelId, open: panel, toggle: togglePanel, close: closePanel } = useStagePanel(shell, dialog !== null);
  const [preset, setPreset] = useState<CameraPreset>("full");
  const [rotateOverride, setRotateOverride] = useState<boolean | null>(null);
  const [unavailable, setUnavailable] = useState<ReadonlySet<string>>(() => new Set());
  const [voice] = useState(() => new StudioVoice());
  const [linkIssue] = useState(() => unknownWho || linkHasUnknownParts(manifest, arrivalSearch));
  const [packedLink] = useState(() => isPackedStudioLink(arrivalSearch));
  const returnKey = useSearchParams().get(RETURN_PARAM);
  const returnTo = useMemo(() => studioReturn(returnKey), [returnKey]);
  const [applied, setApplied] = useState(false);
  const { announce, notify } = voice;

  const hinting = useSyncExternalStore(studioHint.subscribe, studioHint.wanted, () => false);
  const online = useOnline();
  const [shown, setShown] = useState<{ look: Look; lost: number } | null>(null);
  const change = useRef<{ name: string; removed: number[] } | null>(null);
  const newSlot = useRef<string | null>(null);
  const changedAt = useRef<number | null>(null);
  const send = useCallback(
    (event: StudioEvent) => {
      dirty.current = true;
      stage.current?.endShowOff();
      const slot = dressedSlot(manifest, event);
      if (event.type !== "action") {
        const now = performance.now();
        newSlot.current = isQuickChange(changedAt.current, now) ? null : slot;
        changedAt.current = now;
        change.current = null;
        studioHint.dismiss();
      }
      setApplied(false);
      dispatch(event);
    },
    [manifest],
  );

  useEffect(() => () => voice.dispose(), [voice]);

  useEffect(() => {
    if (restored) dirty.current = true;
  }, [restored]);

  useEffect(() => {
    remember(studioMemory, memoryKey(slug), manifest, state);
  }, [slug, manifest, state]);

  useEffect(() => {
    const next = baseOf(manifest, saved);
    if (sameLook(manifest, next.look, state.base)) return;
    dispatch({ type: "rebase", base: next.look, source: next.source });
  }, [manifest, saved, state.base]);

  const pose =
    actionsMissing
      ? null
      : index
        ? isMenuAction(index, state.action)
          ? state.action
          : null
        : isPoseId(state.action)
          ? state.action
          : null;
  const search = withWho(slug, fullSearch(manifest, state.look, pose));

  useEffect(() => {
    if (!dirty.current) return;
    const url = new URL(window.location.href);
    url.search = withReturn(search, returnTo?.key);
    if (url.href === window.location.href) return;
    window.history.replaceState(window.history.state, "", url);
    window.dispatchEvent(new Event(WEAR_EVENT));
  }, [search, returnTo]);


  const fromPassport = returnTo?.key === "passport";
  const capture = useCallback(
    () => ({ view: stage.current?.readView() ?? null, at: stage.current?.playbackTime() ?? null }),
    [],
  );
  const [arrivalView] = useState(() => {
    const view = readViewParam(new URLSearchParams(arrivalSearch).get("cam"));
    return view ? stageViewOf(view, person !== null) : null;
  });
  const arrivalApplied = useRef(false);
  useEffect(() => {
    if (!stageReady || arrivalApplied.current || !arrivalView) return;
    if (stage.current?.showView(arrivalView)) arrivalApplied.current = true;
  }, [stageReady, arrivalView]);

  const shareable = !policy.neverBare || stageReady;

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

  const stageSize = useStageSize(backdrop);
  const background = useStageBackground(prefs.background, stageSize, () => notify(t("background.failed"), LONG_NOTICE));

  const posed = useMemo(() => poseGroups(index).length > 0, [index]);
  const badPose = person === null && index !== null && state.action !== null && !isMenuAction(index, state.action);
  const linkChecked = useRef(false);
  useEffect(() => {
    if (person === null || index === null || state.action === null) return;
    if (!isMenuAction(index, state.action)) dispatch({ type: "action", id: null });
  }, [person, index, state.action]);
  useEffect(() => {
    if (linkChecked.current || (index === null && !actionsMissing)) return;
    linkChecked.current = true;
    if (!linkIssue && !badPose) return;
    if (badPose) dispatch({ type: "action", id: null });
    const discard = packedLink && badPose;
    if (discard) dispatch({ type: "reset" });
    dirty.current = true;
    const url = new URL(window.location.href);
    url.search = withReturn(
      withWho(slug, !discard && isDraft(manifest, state) ? fullSearch(manifest, state.look, null) : ""),
      returnTo?.key,
    );
    window.history.replaceState(window.history.state, "", url);
    window.dispatchEvent(new Event(WEAR_EVENT));
    voice.notify(t(unknownWho ? "unknownWho" : "badLink"), LONG_NOTICE);
  }, [unknownWho, index, actionsMissing, linkIssue, badPose, packedLink, manifest, state, voice, t, returnTo, slug]);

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
  const customTitle = person ? t("dress.lookFor", { name: person.name }) : t("customLook");
  const title =
    source.kind === "set"
      ? (() => {
          const set = manifest.sets.find((entry) => entry.slug === source.slug);
          return set ? setLabel(set) : customTitle;
        })()
      : source.kind === "saved"
        ? (savedLooks.find((entry) => entry.id === source.id)?.name ?? customTitle)
        : customTitle;
  const showOffNewPiece = () => {
    const action = showOffFor({ index, slot: newSlot.current, pose: state.action, reduced, unavailable });
    newSlot.current = null;
    if (action) stage.current?.showOff(action);
  };
  const names = (ids: readonly number[]) =>
    new Intl.ListFormat(locale, { type: "conjunction" }).format(
      ids.flatMap((id) => {
        const piece = manifest.pieces[String(id)];
        return piece ? [pieceLabel(piece)] : [];
      }),
    );
  const undress = () => {
    if (!shown) return;
    const missed = change.current?.name || names(newlyChosen(manifest, shown.look, state.look));
    newSlot.current = null;
    send({ type: "revert", look: shown.look });
    notify(missed ? t("pieceFailed", { piece: missed }) : t("dress.pieceFailed"), LONG_NOTICE);
  };
  const dressed = ({ lost }: DressedState) => {
    if (shown && lost > shown.lost && newlyChosen(manifest, shown.look, state.look).length > 0) {
      undress();
      return;
    }
    setShown({ look: state.look, lost });
    const made = change.current;
    change.current = null;
    if (made) voice.dismiss();
    if (made && made.removed.length > 0) notify(t("cameOff", { name: made.name, removed: names(made.removed) }));
    else if (made) announce(t("a11y.nowWearing", { name: made.name }));
    showOffNewPiece();
  };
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
  const applicable = onApply === null ? false : saved ? canApply(manifest, state.look, saved) : draft;

  const pending = useMemo<ReadonlySet<number>>(() => {
    const chosen = Object.values(knownPicks(manifest, state.look.pieces));
    if (stageStatus === "failed") return new Set();
    const there = new Set(shown ? Object.values(knownPicks(manifest, shown.look.pieces)) : []);
    return new Set(chosen.filter((id) => !there.has(id)));
  }, [manifest, state.look.pieces, shown, stageStatus]);

  const toggle = (target: ToggleTarget) => {
    const event = toggleEvent(manifest, state.look, target, prefs.setFeatures === "mine");
    if (!event) return;
    const set = target.kind === "set" ? manifest.sets.find((entry) => entry.slug === target.slug) : null;
    const name = target.kind === "piece" ? names([target.id]) : set ? setLabel(set) : "";
    const removed = cameOff(manifest, state, event);
    send(event);
    if (event.type === "wear" || event.type === "wearSet") change.current = { name, removed };
    else announce(t("a11y.tookOff", { name }));
  };

  const value: StudioValue = {
    manifest,
    wardrobe,
    sets,
    offers,
    wearer: person ? "neighbors" : "you",
    state,
    send,
    toggle,
    pending,
    saved,
    prefs,
    index,
    worn,
    openDialog: setDialog,
    announce,
    policy,
    person,
  };

  const stageSource = useMemo<StageSource | undefined>(
    () =>
      person
        ? { state: { status: "ready", manifest, version: "" }, base: DRESSUP_URL, clipBase: CHARACTER_URL }
        : undefined,
    [person, manifest],
  );

  const random = () => {
    send({ type: "random", seed: Math.random(), keepFeatures: prefs.setFeatures === "mine" });
  };
  const apply = () => {
    if (!onApply) return;
    onApply(state.look);
    dispatch({ type: "applied" });
    setApplied(true);
    wearingButton.current?.focus({ preventScroll: true });
  };
  const reset = () => {
    send({ type: "reset" });
    setDialog(null);
    notify(person ? t("back.neighbor", { name: person.name }) : t("back.you"));
  };
  const loadSaved = (entry: SavedLook) => {
    send({ type: "load", look: entry.look, source: { kind: "saved", id: entry.id } });
    send({ type: "action", id: restrictPose(manifest, person !== null, entry.pose ?? null) });
    announce(t("a11y.nowWearing", { name: entry.name }));
    setDialog(null);
  };
  const clipFailed = (id: string) => {
    setUnavailable((known) => new Set([...known, id]));
    if (state.action === id) dispatch({ type: "action", id: null });
    notify(t("actions.failed"), LONG_NOTICE);
  };
  const choosePose = (id: string | null) => {
    if (id) setUnavailable((known) => new Set([...known].filter((entry) => entry !== id)));
    send({ type: "action", id });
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
  const close = () => setDialog(null);

  const portrait = usePassportPortrait({ person, look: state.look, pose, capture });
  const passportInBar = fromPassport && portrait.offered;
  const goldInBar = passportInBar || applicable;
  const view: StageView = {
    preset,
    autoRotate,
    canRotate: !reduced,
    onPreset: (next) => {
      setPreset(next);
      if (next === "close") setRotateOverride(false);
    },
    onAutoRotate: (on) => {
      setRotateOverride(on);
      updatePrefs({ autoRotate: on });
    },
    onReset: resetView,
    onZoom: (steps) => stage.current?.zoom(steps),
  };

  return (
    <StudioContext.Provider value={value}>
      <StudioReturnBar target={returnTo} applied={applied} />
      <div ref={shell} className="studio-shell" data-searching={(searching && !panel) || undefined}>
        <div className="studio-stage">
          <StudioStage
            look={state.look}
            motion={motion}
            quality={quality}
            cameraPreset={preset}
            autoRotate={autoRotate}
            backdrop={background.base}
            picture={background.shown?.picture ?? null}
            label={stageLabel}
            name={person?.name ?? null}
            handle={stage}
            backdropRef={backdrop}
            onClipFailed={clipFailed}
            onAutoRotateStop={() => setRotateOverride(false)}
            onResetView={resetView}
            source={stageSource}
            neverBare={policy.neverBare}
            lively={person !== null}
            onDressed={dressed}
            onRefused={undress}
            onStatus={setStageStatus}
            className="size-full max-lg:rounded-none"
            top={
              <div className="pointer-events-none absolute inset-x-2 top-1 z-lift flex items-start justify-between gap-2 *:pointer-events-auto lg:inset-x-3 lg:top-3">
                {picker}
                <StudioToolbar moreOpen={dialog?.name === "more"} onMore={() => setDialog({ name: "more" })} />
              </div>
            }
            bottom={
              <>
                <div className="pointer-events-none absolute inset-x-3 bottom-14 z-lift flex flex-col items-center gap-1.5 md:inset-x-40 md:bottom-3">
                  <NoticeChip voice={voice} />
                  {!online ? (
                    <StageTip>{t("offline")}</StageTip>
                  ) : hinting && stageReady && !panel ? (
                    <StageTip>{t("hint")}</StageTip>
                  ) : null}
                </div>
                <div className="pointer-events-none absolute inset-x-2 bottom-1 z-lift flex justify-between gap-2 *:pointer-events-auto lg:inset-x-3 lg:bottom-3">
                  {posed && (
                    <PanelButton
                      icon={PersonStanding}
                      open={panel === "pose"}
                      panelId={panelId}
                      onClick={(button) => togglePanel("pose", button)}
                    >
                      {t("actions.label")}
                    </PanelButton>
                  )}
                  <PanelButton
                    icon={Picture}
                    open={panel === "background"}
                    panelId={panelId}
                    onClick={(button) => togglePanel("background", button)}
                    className="ml-auto"
                  >
                    {t("background.label")}
                  </PanelButton>
                </div>
              </>
            }
          />
          {dialog?.name === "more" && (
            <MoreMenu
              view={view}
              savedCount={savedLooks.length}
              onRandom={random}
              onClose={close}
            />
          )}
        </div>
        <WardrobePanel tab={tab} onTab={setTab} onSearching={setSearching} hidden={panel !== null} />
        {panel === "pose" && index && (
          <PosePanel
            key="pose"
            panelId={panelId}
            index={index}
            value={state.action}
            still={reduced}
            onChange={choosePose}
            onClose={closePanel}
          />
        )}
        {panel === "background" && (
          <BackgroundPanel
            key="background"
            panelId={panelId}
            value={background.id}
            loading={background.loading}
            stage={stageSize}
            onPick={background.pick}
            onClose={closePanel}
          />
        )}
        <div className="studio-bar flex items-center gap-2">
          <button
            ref={wearingButton}
            type="button"
            aria-haspopup="dialog"
            onClick={() => setDialog({ name: "wearing" })}
            className="inline-flex min-h-11 flex-none cursor-pointer items-center gap-2 rounded-ctl border border-line-strong bg-chip px-3 py-1 font-display text-small font-extrabold text-ink transition-colors duration-150 hover:border-line-strong"
          >
            <span aria-hidden className={cn("flex -space-x-2 max-lg:hidden", clothes.length === 0 && "hidden")}>
              {clothes.slice(0, 5).map((piece) => (
                <IconTile
                  key={piece.id}
                  entity={{ id: piece.ref, kind: "clothing", icon: wardrobe[piece.id]?.icon }}
                  size="xs"
                  className="border-chip"
                />
              ))}
            </span>
            <Shirt aria-hidden className={cn("size-5 flex-none max-sm:hidden", clothes.length > 0 && "lg:hidden")} strokeWidth={2.25} />
            <span className="whitespace-nowrap">{t("wearingCount", { count: clothes.length })}</span>
          </button>
          <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              aria-label={t("save.button")}
              title={t("save.button")}
              onClick={() => setDialog({ name: "save" })}
              className={cn(buttonClasses({ variant: "secondary", size: "compact" }), goldInBar ? "max-sm:w-11 max-sm:flex-none max-sm:px-0" : "min-w-11 max-sm:px-3")}
            >
              <Bookmark aria-hidden className={cn("size-4 flex-none", !goldInBar && "max-sm:hidden")} strokeWidth={2.5} />
              <span className={cn("min-w-0 truncate", goldInBar && "max-sm:sr-only")}>{t("save.submit")}</span>
            </button>
            <button
              type="button"
              aria-label={t("share.button")}
              title={t("share.button")}
              disabled={!shareable}
              onClick={() => setDialog({ name: "share" })}
              className={cn(buttonClasses({ variant: "secondary", size: "compact" }), goldInBar ? "max-sm:w-11 max-sm:flex-none max-sm:px-0" : "min-w-11 max-sm:px-3")}
            >
              <Share2 aria-hidden className={cn("size-4 flex-none", !goldInBar && "max-sm:hidden")} strokeWidth={2.5} />
              <span className={cn("min-w-0 truncate", goldInBar && "max-sm:sr-only")}>{t("share.button")}</span>
            </button>
            {passportInBar && (
              <PassportButton portrait={portrait} disabled={!shareable} emphasis className="min-w-0 max-sm:px-3" />
            )}
            {applicable && (
              <Button size="compact" onClick={apply} className="min-w-0 max-sm:px-3">
                <span className="truncate sm:hidden">{t("draft.applyShort")}</span>
                <span className="truncate max-sm:hidden">{t("draft.apply")}</span>
              </Button>
            )}
          </div>
        </div>
        <SpokenRegion voice={voice} />
      </div>
      {portrait.dialogs}

      {dialog?.name === "wearing" && <WearingSheet pieces={clothes} onReset={reset} onClose={close} />}
      {dialog?.name === "settings" && <StudioSettings part={dialog.part} onClose={close} />}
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
          background={background.shown}
          minicorner={policy.minicorner}
          neighborName={person?.name ?? null}
          passport={person !== null && !fromPassport ? portrait : null}
          onClose={close}
        />
      )}
    </StudioContext.Provider>
  );
}
