"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import { useLocale, useTranslations } from "next-intl";
import { usePieceIndex, type PieceIndex } from "@/app/components/blueprints/BlueprintParts";
import { useDressRoster } from "@/app/components/character/dress-roster-context";
import { PieceSearch } from "@/app/components/blueprints/BlueprintForm";
import { settledManifest } from "@/app/components/character/manifest-store";
import { Notice } from "@/app/components/contribute/shared";
import { ActivityPicker } from "./ActivityPicker";
import { forgetPortrait, switchPortrait, useStoredPortrait } from "./passport-neighbor-store";
import { VisitorPortrait } from "./VisitorPortrait";
import { PassportDress, PassportDressLink } from "./PassportDress";
import type { DressSource } from "./use-dress-href";
import { SampleFigure, StageActions, StagePicture, StageSkeleton } from "./PassportStage";
import { PieceList } from "@/app/components/profile/ProfileParts";
import { rememberMarketToken, useMarketMemory, useMinuteClock } from "@/app/components/tools/market-store";
import { Button, Select, TextInput, buttonClasses } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import {
  PassportPrices,
  listPassportPrices,
  loadCropCatalog,
  useCropCatalog,
  useOwnListing,
} from "./PassportPrices";
import { StarCodeInput } from "@/app/components/ui/StarCodeInput";
import { canPickEntry, pickableRefs } from "@/lib/neighbor-picture";
import { ImportNotice, useAnonymousImportAvailable, useImportRunner } from "@/app/components/ui/UidImport";
import type { Look } from "@/lib/character";
import { SERVERS } from "@/lib/daily-reset";
import {
  EMPTY_DRAFT,
  bodyFromState,
  checkDraft,
  draftChanged,
  daysLeft,
  draftBeforeImport,
  draftFromPreview,
  draftFromState,
  PASSPORT_IMPORT_FIELDS,
  PASSPORT_KEEP_DAYS,
  withLook,
  withoutPictureless,
  type PassportDraft,
} from "@/lib/anonymous-passport";
import {
  ApiError,
  editorApi,
  signInHref,
  type AnonymousPassportBody,
  type AnonymousPassportState,
} from "@/lib/editor-api";
import { UNKNOWN, known, visitorImportPlan, type Known } from "@/lib/import-snapshot";
import { retargetStarCode } from "@/lib/friend-card";
import { portraitKey } from "@/lib/passport-neighbor";
import { passportStamp } from "@/lib/passport-stamp";
import { PLAYER_NAME_MAX } from "@/lib/player-profile";
import {
  NO_PRICES,
  checkPriceRows,
  marketNote,
  planListing,
  passportPreview,
  pricesBody,
  pricesFromPreview,
  pricesServer,
  rowsFromCrops,
  type PricesDraft,
} from "@/lib/passport-prices";
import { cardThemeId, type CardThemeId } from "@/lib/share-card/card-themes";
import type { MarketCardFormat } from "@/lib/share-card/market";
import { passportCardPath } from "@/lib/share-card/market";
import { samplePassportPath } from "@/lib/share-card/sample";
import { composeVisitorCard } from "@/lib/passport-composite";
import { serialQueue } from "@/lib/passport-queue";
import { saveFlow, type SaveFlow } from "@/lib/passport-saves";
import { composeKeyOf, latestComposer, type Composer } from "@/lib/passport-composer";
import { importOutcome, savedLookFromPreview, starCodeShownServer, type ImportField } from "@/lib/uid-import";

const CharacterShot = dynamic(() => import("./CharacterShot").then((loaded) => loaded.CharacterShot), {
  ssr: false,
});

type Wrong = "name" | "uid" | "starCode";
const FRIENDS_MAX = 3;
const NEIGHBOR_KINDS = ["neighbor"] as const;

function NeighborPick({
  label,
  hint,
  find,
  placeholder,
  refs,
  max,
  onChange,
  span,
  index,
}: {
  index: PieceIndex | null;
  span: string;
  label: string;
  hint: string;
  find: string;
  placeholder: string;
  refs: string[];
  max: number;
  onChange: (next: string[]) => void;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-2 ${span}`} role="group" aria-label={label}>
      <div className="flex flex-col gap-1">
        <span className="text-small font-bold">{label}</span>
        <span className="text-fine text-muted">{hint}</span>
      </div>
      {refs.length > 0 && (
        <PieceList refs={refs} index={index} onRemove={(ref) => onChange(refs.filter((each) => each !== ref))} />
      )}
      {refs.length < max && (
        <PieceSearch
          kinds={NEIGHBOR_KINDS}
          label={find}
          placeholder={placeholder}
          exclude={refs}
          only={canPickEntry}
          invalid={false}
          onAdd={(ref) => onChange([...refs, ref].slice(0, max))}
        />
      )}
    </div>
  );
}

export function AnonymousMaker() {
  const t = useTranslations("passportMaker");
  const s = useTranslations("passportStage");
  const cardText = useTranslations("marketBoard.card");
  const imp = useTranslations("uidImport");
  const pp = useTranslations("passportPrices");
  const locale = useLocale() as Locale;
  const serverName = useTranslations("server.names");
  const id = useId();
  const memory = useMarketMemory();
  const clock = useMinuteClock();
  const importAvailable = useAnonymousImportAvailable();
  const pieceIndex = usePieceIndex();
  const pieceIndexRef = useRef(pieceIndex);
  useEffect(() => {
    pieceIndexRef.current = pieceIndex;
  });
  const ready = memory !== null;
  const token = memory?.token ?? "";
  const tokenRef = useRef(token);
  useEffect(() => {
    tokenRef.current = token;
  });
  const [state, setState] = useState<AnonymousPassportState | null>(null);
  const stateRef = useRef<AnonymousPassportState | null>(null);
  const quickQueue = useRef(serialQueue());
  const [looked, setLooked] = useState(false);
  const [draft, setDraftState] = useState<PassportDraft>(EMPTY_DRAFT);
  const draftRef = useRef<PassportDraft>(EMPTY_DRAFT);
  const setDraft = useCallback((next: PassportDraft | ((now: PassportDraft) => PassportDraft)) => {
    draftRef.current = typeof next === "function" ? next(draftRef.current) : next;
    setDraftState(draftRef.current);
  }, []);
  const flow = useRef<SaveFlow<PassportDraft> | null>(null);
  flow.current ??= saveFlow<PassportDraft>({ get: () => draftRef.current, set: (update) => setDraft(update) }, quickQueue.current);
  const [wrong, setWrong] = useState<Wrong | null>(null);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [problem, setProblem] = useState("");
  const [saved, setSaved] = useState(false);
  const [staged, setStaged] = useState<Look | null>(null);
  const [prices, setPrices] = useState<PricesDraft>(NO_PRICES);
  const [alsoList, setAlsoList] = useState(false);
  const [listedDone, setListedDone] = useState(false);
  const [listingVersion, setListingVersion] = useState(0);
  const [badPrice, setBadPrice] = useState<string | null>(null);
  const [pendingTheme, setPendingTheme] = useState<CardThemeId | null>(null);
  const [pendingFormat, setPendingFormat] = useState<MarketCardFormat | null>(null);
  const [uidSaves, setUidSaves] = useState(0);
  const pictureRef = useRef<HTMLDivElement>(null);
  const figureCount = useRef(0);
  const [figure, setFigure] = useState<{ key: string; data: string | null; id: number } | null>(null);
  const composedRef = useRef<{ key: string; url: string; blob: Blob } | null>(null);
  const composerRef = useRef<Composer<{ url: string; blob: Blob }> | null>(null);
  const [composeFailed, setComposeFailed] = useState("");
  const offered = useDressRoster();
  const stored = useStoredPortrait();
  const neighborOn = stored !== null && stored.on;
  const lookKey = portraitKey(stored, state?.look ?? null);
  const hasPicture = lookKey !== "";
  const dressSource: DressSource = neighborOn ? { kind: "neighbor", portrait: stored } : null;
  const onFigure = useCallback(
    (data: string | null) => {
      figureCount.current += 1;
      setFigure({ key: lookKey, data, id: figureCount.current });
    },
    [lookKey],
  );
  const [composed, setComposed] = useState<{ key: string; url: string; blob: Blob } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<"idle" | "asking" | "failed" | "done">("idle");

  const cropCatalog = useCropCatalog(prices.rows.length > 0);
  const ownListing = useOwnListing(token, prices.rows.length > 0 && token !== "", listingVersion);

  useEffect(() => {
    if (!ready) return;
    const key = tokenRef.current;
    if (!key) {
      setLooked(true);
      return;
    }
    let current = true;
    editorApi
      .anonymousPassport(key)
      .then((answer) => {
        if (!current) return;
        stateRef.current = answer.passport;
        setState(answer.passport);
        if (answer.passport) {
          setDraft(draftFromState(answer.passport));
          setPrices({ rows: rowsFromCrops(answer.passport.prices.crops), dirty: false });
        }
      })
      .catch(() => undefined)
      .finally(() => current && setLooked(true));
    return () => {
      current = false;
    };
  }, [ready, setDraft]);

  const change = (changes: Partial<PassportDraft>, keepLook = true) => {
    setDraft((now) => ({ ...now, ...changes }));
    setSaved(false);
    setConfirmDelete("idle");
    if (!keepLook) setStaged(null);
  };

  async function restorePassport(previous: AnonymousPassportState | null) {
    try {
      if (!previous) {
        await editorApi.deleteAnonymousPassport(tokenRef.current);
        stateRef.current = null;
        setState(null);
        return;
      }
      const body: AnonymousPassportBody = {
        ...bodyFromState(previous, {}),
        frame: previous.frame,
        prices: { server: previous.prices.server ?? pricesServer(previous.player.server) ?? SERVERS[0], crops: previous.prices.crops },
        ...(previous.look ? { look: previous.look } : { clearLook: true }),
      };
      await quickQueue.current(() => persist(body));
    } catch {
      setProblem(t("errors.failed"));
    }
  }

  async function previousPassport(): Promise<Known<AnonymousPassportState | null>> {
    const key = tokenRef.current;
    if (!key) return known(null);
    try {
      const answer = await editorApi.anonymousPassport(key);
      stateRef.current = answer.passport;
      setState(answer.passport);
      return known(answer.passport);
    } catch {
      return UNKNOWN;
    }
  }

  async function saveImported(
    next: PassportDraft,
    nextPrices: PricesDraft,
    look: Look | null,
    catalog: Awaited<ReturnType<typeof loadCropCatalog>>,
  ): Promise<AnonymousPassportState | null> {
    const checked = checkDraft(next, stateRef.current?.player.starCode);
    if (!checked.ok) return null;
    const rows = checkPriceRows(nextPrices.rows, catalog);
    const sent = nextPrices.dirty && rows.ok ? pricesBody(nextPrices, rows.crops, next.server, stateRef.current?.prices.server ?? null) : undefined;
    return quickQueue.current(() =>
      persist({
        ...withLook(withoutPictureless(checked.body, pieceIndexRef.current), look),
        ...(sent ? { prices: sent } : {}),
        ...(neighborOn ? { frame: true } : {}),
      }),
    );
  }

  const { phase, run, undo } = useImportRunner({
    anonymous: true,
    onBusy: setImporting,
    stamp: JSON.stringify([draft, staged !== null, prices]),
    onImport: async (preview) => {
      const before = { draft, staged, prices, alsoList };
      const previous = await previousPassport();
      const savedUid = stateRef.current?.player.uid;
      const hasPieces = preview.look.pieces.length + preview.dropped.pieces > 0;
      const studio = hasPieces ? await settledManifest() : null;
      const unread = hasPieces && studio?.status !== "ready";
      const made = studio?.status === "ready" ? savedLookFromPreview(studio.manifest, preview, null) : null;
      const catalog = await loadCropCatalog(locale);
      const found = pricesFromPreview(preview, catalog);
      const nextPrices: PricesDraft = found.rows.length > 0 ? { rows: found.rows, dirty: true } : prices;
      if (found.rows.length > 0) {
        setPrices(nextPrices);
        setAlsoList(false);
        setBadPrice(null);
        setListedDone(false);
      }
      const nextDraft = draftFromPreview(draft, preview);
      setDraft(nextDraft);
      setStaged(made ? made.look : null);
      setWrong(null);
      setSaved(false);
      setProblem("");
      const passport = visitorImportPlan(previous).commit
        ? await saveImported(nextDraft, nextPrices, made ? made.look : null, catalog)
        : null;
      if (passport) {
        setStaged(null);
        setPrices({ rows: rowsFromCrops(passport.prices.crops), dirty: false });
        setDraft(draftFromState(passport));
        setSaved(true);
      }
      const uses: ImportField[] = [...PASSPORT_IMPORT_FIELDS, "prices"];
      if (made) uses.push("look");
      const lookLeft = unread ? 0 : made ? made.left : preview.look.pieces.length + preview.dropped.pieces;
      return importOutcome(passportPreview(preview, found.rows), uses, {
        left: preview.dropped.neighbors + lookLeft + found.left,
        leftBy: { neighbors: preview.dropped.neighbors, pieces: lookLeft, crops: found.left },
        market: marketNote(preview),
        overlap: made?.overlap,
        lookUnread: unread,
        card: passport ? "updated" : "failed",
        undo: () => {
          setDraft(draftBeforeImport(before.draft, savedUid));
          setStaged(before.staged);
          setPrices(before.prices);
          setAlsoList(before.alsoList);
          setSaved(false);
          setProblem("");
          if (passport && previous.known) void restorePassport(previous.value);
        },
      });
    },
  });

  async function persist(body: AnonymousPassportBody): Promise<AnonymousPassportState | null> {
    try {
      const result = await editorApi.saveAnonymousPassport(body, tokenRef.current);
      if (result.token) {
        rememberMarketToken(result.token);
        tokenRef.current = result.token;
      }
      stateRef.current = result.passport;
      setState(result.passport);
      return result.passport;
    } catch (error) {
      setProblem(
        error instanceof ApiError && error.status === 429
          ? t(error.message === "limit:day" ? "errors.limitedDay" : "errors.limited")
          : t("errors.failed"),
      );
      return null;
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving || importing) return;
    const checked = checkDraft(draft, state?.player.starCode);
    if (!checked.ok) {
      setWrong(checked.field);
      setSaved(false);
      return;
    }
    const rows = checkPriceRows(prices.rows, prices.dirty ? await loadCropCatalog(locale) : cropCatalog);
    if (prices.dirty && prices.rows.length > 0 && !pricesServer(draft.server)) {
      setProblem(pp("needServer"));
      return;
    }
    if (prices.dirty && !rows.ok) {
      setBadPrice(rows.id);
      setSaved(false);
      return;
    }
    const priced = rows.ok ? rows.crops : [];
    const sent = pricesBody(prices, priced, draft.server, state?.prices.server ?? null);
    setWrong(null);
    setBadPrice(null);
    setProblem("");
    setListedDone(false);
    setSaving(true);
    let adopted: AnonymousPassportState | null = null;
    const outcome = await flow.current!.full<AnonymousPassportState>(
      async (latest) => {
        const again = checkDraft(latest, stateRef.current?.player.starCode);
        if (!again.ok) return { kind: "failed" };
        const result = await persist({
          ...withLook(withoutPictureless(again.body, pieceIndexRef.current), staged),
          ...(sent ? { prices: sent } : {}),
          ...(neighborOn ? { frame: true } : {}),
        });
        return result ? { kind: "saved", value: result } : { kind: "failed" };
      },
      (value, unsettled) => {
        adopted = value;
        setDraft({ ...draftFromState(value), ...unsettled });
      },
    );
    const passport = adopted as AnonymousPassportState | null;
    if (outcome.kind !== "saved" || !passport) {
      setSaving(false);
      return;
    }
    setStaged(null);
    setPrices({ rows: rowsFromCrops(passport.prices.crops), dirty: false });
    const plan = planListing(alsoList, priced, pricesServer(passport.player.server), passport.player.starCode, passport.player.name);
    if (plan.kind === "blocked") setProblem(pp("listBlocked"));
    if (plan.kind === "list") {
      const listed = await listPassportPrices({
        own: ownListing,
        identity: { starCode: plan.starCode, server: plan.server, name: plan.name },
        crops: plan.crops,
        token: tokenRef.current,
      });
      if (listed.ok) {
        if (listed.token) {
          rememberMarketToken(listed.token);
          tokenRef.current = listed.token;
        }
        setListedDone(true);
        setAlsoList(false);
        setListingVersion((now) => now + 1);
      } else {
        setProblem(`${pp("listFailed")} ${listed.message}`.trim());
      }
    }
    setSaving(false);
    setSaved(true);
    window.requestAnimationFrame(() => {
      const quiet = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      pictureRef.current?.scrollIntoView({ behavior: quiet ? "auto" : "smooth", block: "start" });
      pictureRef.current?.focus({ preventScroll: true });
    });
  }

  function quick(changes: Partial<Pick<AnonymousPassportBody, "showUid" | "shape" | "theme">>) {
    return flow.current!.quick<AnonymousPassportState>(changes, async (live) => {
      const current = stateRef.current ?? state;
      if (!current) return { kind: "skipped" };
      const next = await persist(bodyFromState(current, live));
      return next ? { kind: "saved", value: next } : { kind: "failed" };
    });
  }

  async function chooseTheme(next: CardThemeId) {
    setPendingTheme(next);
    await quick({ theme: next });
    setPendingTheme((now) => (now === next ? null : now));
  }

  async function chooseFormat(next: MarketCardFormat) {
    setPendingFormat(next);
    await quick({ shape: next });
    setPendingFormat((now) => (now === next ? null : now));
  }

  async function chooseUid(shown: boolean) {
    setUidSaves((now) => now + 1);
    await quick({ showUid: shown });
    setUidSaves((now) => now - 1);
  }

  const wantFrame = neighborOn;
  const needsFrame = state !== null && state.frame !== wantFrame;
  useEffect(() => {
    if (!needsFrame) return;
    void quickQueue.current(async () => {
      const current = stateRef.current;
      if (!current || current.frame === wantFrame) return;
      await persist({ ...bodyFromState(current, {}), frame: wantFrame });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsFrame, wantFrame]);

  async function deletePassport() {
    try {
      await editorApi.deleteAnonymousPassport(tokenRef.current);
      stateRef.current = null;
      setState(null);
      forgetPortrait();
      setDraft(EMPTY_DRAFT);
      setStaged(null);
      setPrices(NO_PRICES);
      setAlsoList(false);
      setSaved(false);
      setConfirmDelete("done");
    } catch {
      setConfirmDelete("failed");
    }
  }

  const label = "flex min-w-0 flex-col gap-1 text-small font-bold";
  const hint = (shown: boolean, text: string) => (
    <span role={shown ? "alert" : undefined} className={shown ? "text-fine font-bold text-danger" : "text-fine font-normal text-muted"}>
      {text}
    </span>
  );
  const remaining = state && clock !== null ? daysLeft(state.expiresAt, clock) : null;
  const busy = saving || importing;

  const loading = !ready || !looked;

  const format: MarketCardFormat = state ? (state.kind === "minimal" ? "wide" : (pendingFormat ?? state.shape)) : "wide";
  const previewing = state === null && neighborOn;
  const cardPath = previewing ? samplePassportPath("wide") : state ? `${passportCardPath(state.token, format)}?t=${encodeURIComponent(passportStamp([state.look ? "look" : "", state.frame ? "frame" : "", state.showUid, state.kind, state.shape, state.theme, state.friends.join(), JSON.stringify(state.player), JSON.stringify(state.prices), state.activities.join()]))}` : "";
  const hobbies = (state?.activities.length ?? 0) > 0;
  const figureState = figure && figure.key === lookKey ? figure : null;
  const figureData = figureState?.data ?? null;
  const figureFailed = figureState !== null && figureState.data === null;
  const composeKey =
    (state || previewing) && figureData && figureState ? composeKeyOf({ cardPath, format, figure: figureState.id, hobbies }) : "";
  useEffect(() => {
    if (!composeKey || !figureData) {
      composerRef.current?.cancel();
      return;
    }
    composerRef.current ??= latestComposer<{ url: string; blob: Blob }>(
      (value, key) => {
        if (composedRef.current) URL.revokeObjectURL(composedRef.current.url);
        composedRef.current = { key, ...value };
        setComposed(composedRef.current);
      },
      (value) => URL.revokeObjectURL(value.url),
    );
    void composerRef.current.run(composeKey, async () => {
      try {
        const response = await fetch(cardPath, { cache: "no-store" });
        if (!response.ok) throw new Error("card");
        const blob = await composeVisitorCard(await response.blob(), figureData, format, hobbies);
        return { url: URL.createObjectURL(blob), blob };
      } catch (error) {
        setComposeFailed(composeKey);
        throw error;
      }
    });
  }, [composeKey, cardPath, figureData, format, hobbies]);
  useEffect(
    () => () => {
      composerRef.current?.cancel();
      if (composedRef.current) URL.revokeObjectURL(composedRef.current.url);
    },
    [],
  );
  const image = composed && composed.key === composeKey ? composed : null;
  const changing = pendingTheme !== null || pendingFormat !== null || uidSaves > 0 || saving;
  const composing = hasPicture && !figureFailed && image === null && !(composeKey !== "" && composeFailed === composeKey);
  const settled = !changing && !composing;
  const unsaved =
    state !== null && (draftChanged(state, draft) || staged !== null || prices.dirty);

  return (
    <section id="make-passport" aria-label={t("title")} className="flex scroll-mt-24 flex-col gap-8">
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:gap-10">
        <div className="flex min-w-0 flex-col gap-2">
          {loading ? (
            <StageSkeleton />
          ) : state ? (
            <>
              <StagePicture ref={pictureRef} path={image?.url ?? cardPath} format={format} alt={t("yourCard")} failed={cardText("failed")} busy={!settled} />
              {neighborOn ? (
                <CharacterShot
                  key={lookKey}
                  look={stored.look}
                  who={stored.who}
                  pose={stored.pose}
                  view={stored.view}
                  at={stored.at}
                  onFigure={onFigure}
                />
              ) : (
                state.look && <CharacterShot key={lookKey} look={state.look} onFigure={onFigure} />
              )}
              {unsaved && (
                <p role="status" className="max-w-[44rem] text-fine font-bold">
                  {s("unsaved")}
                </p>
              )}
              {state.hidden && (
                <Notice tone="error" className="max-w-[44rem]">
                  {t("hidden")}
                </Notice>
              )}
            </>
          ) : (
            neighborOn ? (
              <>
                <StagePicture ref={pictureRef} path={image?.url ?? cardPath} format="wide" alt={t("yourCard")} failed={cardText("failed")} busy={!settled} />
                <CharacterShot
                  key={lookKey}
                  look={stored.look}
                  who={stored.who}
                  pose={stored.pose}
                  view={stored.view}
                  at={stored.at}
                  onFigure={onFigure}
                />
                <p role="status" className="max-w-[44rem] text-fine font-bold">
                  {s("previewUnsaved")}
                </p>
              </>
            ) : (
              <>
                <SampleFigure caption={s("exampleCaption")} />
                <p className="max-w-[44rem] text-small text-muted">{s("empty", { days: PASSPORT_KEEP_DAYS })}</p>
              </>
            )
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          {!loading && <PassportDress source={dressSource} />}
          {!loading && stored && (
            <VisitorPortrait
              portrait={stored}
              hasOwn={Boolean(state?.look)}
              hasPassport={state !== null}
              onSwitch={(on) => void switchPortrait(on, offered)}
              onRemove={() => void forgetPortrait()}
            />
          )}
          {loading ? (
            <div aria-hidden className={token ? "min-h-[32rem] lg:min-h-0" : "min-h-24 lg:min-h-0"} />
          ) : state ? (
            <StageActions
              path={cardPath}
              name={state.token}
              format={format}
              onFormat={(next) => void chooseFormat(next)}
              formatBusy={pendingFormat !== null}
              canFormat={state.kind === "passport"}
              theme={pendingTheme ?? cardThemeId(state.theme)}
              onTheme={(next) => void chooseTheme(next)}
              image={image}
              ready={settled}
              withFigure={hasPicture && !figureFailed && !(composeKey !== "" && composeFailed === composeKey)}
              uid={{ available: state.hasUid, shown: draft.showUid, onChange: (shown) => void chooseUid(shown), busy: false }}
            >
              <div className="flex flex-col gap-1">
                <a rel="nofollow" href={signInHref("/tools/passport")} className={`${buttonClasses({ variant: "secondary", size: "sm" })} min-h-11! justify-center`}>
                  {t("signIn.button")}
                </a>
                <p className="text-fine text-muted">{s("signInReason")}</p>
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center justify-between gap-x-3">
                {remaining !== null && (
                  <p className="text-fine text-muted">
                    {remaining >= PASSPORT_KEEP_DAYS ? t("expiresFull", { days: PASSPORT_KEEP_DAYS }) : t("expires", { count: remaining })}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {confirmDelete === "asking" ? (
                    <>
                      <Button variant="secondary" size="sm" className="min-h-11!" onClick={() => void deletePassport()}>
                        {t("delete.confirm")}
                      </Button>
                      <Button variant="quiet" size="sm" className="min-h-11!" onClick={() => setConfirmDelete("idle")}>
                        {t("delete.cancel")}
                      </Button>
                    </>
                  ) : (
                    <Button variant="quiet" size="sm" className="min-h-11!" onClick={() => setConfirmDelete("asking")}>
                      {t("delete.button")}
                    </Button>
                  )}
                </div>
                </div>
                {confirmDelete === "failed" && <Notice tone="error">{t("delete.failed")}</Notice>}
              </div>
            </StageActions>
          ) : (
            <div className="flex flex-col gap-1.5">
              <a rel="nofollow" href={signInHref("/tools/passport")} className={`${buttonClasses({ variant: "secondary", size: "sm" })} min-h-11! justify-center`}>
                {t("signIn.button")}
              </a>
              <p className="text-fine text-muted">{s("signInReason")}</p>
              {confirmDelete === "done" && <Notice tone="done">{t("delete.done")}</Notice>}
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <div>
          <h2>{t("title")}</h2>
          <p className="mt-1 max-w-measure text-small text-muted">{s("formLead")}</p>
        </div>
        <form id="make-passport-form" onSubmit={(event) => void submit(event)} noValidate className="flex w-full scroll-mt-24 flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className={`${label} col-span-full`}>
              <label htmlFor={`${id}-uid`}>{t("fields.uid")}</label>
              <div className="flex max-w-xl items-start gap-2">
                <TextInput
                  id={`${id}-uid`}
                  className="min-w-0 flex-1"
                  value={draft.uid}
                  onChange={(event) => change({ uid: event.target.value }, event.target.value === draft.uid)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" || !importAvailable) return;
                    event.preventDefault();
                    if (!busy) void run(draft.uid);
                  }}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={12}
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={wrong === "uid"}
                  aria-describedby={`${id}-uid-hint`}
                />
                {importAvailable && (
                  <Button type="button" className="min-h-11 flex-none" disabled={busy} onClick={() => void run(draft.uid)}>
                    {importing ? imp("loading") : imp("button")}
                  </Button>
                )}
              </div>
              <span id={`${id}-uid-hint`}>{hint(wrong === "uid", wrong === "uid" ? t("errors.uid") : t("fields.uidHint"))}</span>
              <ImportNotice phase={phase} onUndo={undo} />
            </div>
            <label className={label}>
              {t("fields.name")}
              <TextInput
                value={draft.name}
                onChange={(event) => {
                  change({ name: event.target.value });
                  if (wrong === "name") setWrong(null);
                }}
                maxLength={PLAYER_NAME_MAX}
                autoComplete="off"
                aria-invalid={wrong === "name"}
              />
              {wrong === "name" && hint(true, t("errors.name"))}
            </label>
            <label className={label}>
              {t("fields.server")}
              <Select
                value={draft.server}
                onChange={(event) => change({ server: event.target.value, starCode: retargetStarCode(draft.starCode, event.target.value) })}
              >
                <option value="">{t("fields.serverNone")}</option>
                {SERVERS.map((server) => (
                  <option key={server} value={server}>
                    {serverName(server)}
                  </option>
                ))}
              </Select>
            </label>
            <label className={label}>
              {t("fields.starCode")}
              <StarCodeInput
                value={draft.starCode}
                server={starCodeShownServer(draft.starCode, draft.server)}
                onCode={(code, server) => {
                  change({ starCode: code, server: server ?? draft.server });
                  if (wrong === "starCode") setWrong(null);
                }}
                aria-invalid={wrong === "starCode"}
              />
              {hint(wrong === "starCode", wrong === "starCode" ? t("errors.starCode") : t("fields.starCodeHint"))}
            </label>
            <NeighborPick
              span="sm:col-span-2 lg:col-span-1"
              label={t("fields.favorite")}
              hint={t("fields.favoriteHint")}
              find={t("fields.find")}
              placeholder={t("fields.placeholder")}
              index={pieceIndex}
              refs={pickableRefs(draft.neighbor ? [draft.neighbor] : [], pieceIndex)}
              max={1}
              onChange={(next) => change({ neighbor: next[0] ?? "" })}
            />
            <div className="flex min-w-0 flex-col justify-end sm:col-span-2 lg:col-span-1">
              <PassportDressLink source={dressSource} />
            </div>
            <NeighborPick
              span="sm:col-span-2"
              label={t("fields.friends")}
              hint={t("fields.friendsHint")}
              find={t("fields.find")}
              placeholder={t("fields.placeholder")}
              index={pieceIndex}
              refs={pickableRefs(draft.friends, pieceIndex)}
              max={FRIENDS_MAX}
              onChange={(next) => change({ friends: next })}
            />
            <ActivityPicker value={draft.activities} onChange={(next) => change({ activities: next })} />
            <PassportPrices
              draft={prices}
              crops={cropCatalog}
              badId={badPrice}
              existing={ownListing !== null}
              listed={alsoList}
              onListed={setAlsoList}
              canList={draft.starCode.trim() !== "" && pricesServer(draft.server) !== null}
              onChange={(next) => {
                setPrices(next);
                setBadPrice(null);
                setSaved(false);
              }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" className="min-h-11" disabled={busy}>
              {saving ? t("saving") : t("save")}
            </Button>
            {unsaved && !busy && <span className="text-small font-bold">{s("unsaved")}</span>}
            <span role="status" className="text-small text-muted">
              {saved ? `${t("saved")}${listedDone ? ` ${pp("listed")}` : ""}` : ""}
            </span>
          </div>
          {problem && <Notice tone="error">{problem}</Notice>}
        </form>
      </div>
    </section>
  );
}
