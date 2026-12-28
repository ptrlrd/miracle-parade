"use client";

import { StarCodeInput } from "@/app/components/ui/StarCodeInput";
import { useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Minus, Plus, X } from "lucide-react";
import { Notice } from "@/app/components/contribute/shared";
import { ImportNotice } from "@/app/components/ui/UidImport";
import { starCodeConflict, starCodeShownServer, type ImportOutcome } from "@/lib/uid-import";
import Modal from "@/app/components/shell/Modal";
import { RemoveListing } from "@/app/components/tools/MarketParts";
import { roundButtonClasses } from "@/app/components/tools/calculator-parts";
import { SheetClose } from "@/app/components/tools/MarketItemSheet";
import { Segmented } from "@/app/components/ui/Segmented";
import { Button, IconTile, Select, TextInput, chipClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { SERVERS, isServer, type GameServer } from "@/lib/daily-reset";
import { FRIEND_NAME_MAX, retargetStarCode, starCodeServer, textLength, tidyText } from "@/lib/friend-card";
import {
  MAX_MARKET_GOODS,
  PRICE_CHANGE_LOCAL_HOURS,
  checkMarketDraft,
  closestGroup,
  cropArt,
  cropPriceFits,
  goodPriceCeiling,
  missingWanted,
  nextTurn,
  planetStepError,
  stepPrice,
  timeLeft,
  wantedGroups,
  type HeldPrices,
  type MarketCatalog,
  type MarketCrop,
  type MarketDraft,
  type MarketGood,
  type MarketListingFields,
} from "@/lib/market-board";
import {
  customPriceIds,
  groupGoodsByShelf,
  resetPrice,
  setCustomPrice,
  toggleGood,
} from "@/lib/market-goods";
import { holdsPrices, typedPrices } from "@/lib/planet-scan";
import { matchNames, prepareNames } from "@/lib/profit";

const STEPS = ["planet", "crops", "goods"] as const;
const PICKER_PAGE = 8;
const PICKED_VISIBLE = 4;
const PRICE_INPUT =
  "h-11 min-w-0 rounded-ctl border border-line-strong bg-paper px-2 text-center text-base font-extrabold text-ink tabular-nums placeholder:font-normal placeholder:text-muted hover:border-line-strong";

function artOf(good: MarketGood) {
  return { id: good.id, kind: good.kind, ...(good.icon ? { icon: good.icon } : {}) };
}

export function MarketHandSheet({
  catalog,
  initial,
  ready,
  updating,
  recent,
  now,
  onSubmit,
  onRemove,
  removing,
  share,
  startAt = 0,
  imported = null,
  held,
  scanned,
  onBack,
  onClose,
}: {
  catalog: MarketCatalog;
  initial: MarketDraft;
  ready: boolean;
  updating: boolean;
  recent: readonly string[];
  now: number | null;
  onSubmit: (listing: MarketListingFields) => Promise<string | null>;
  onRemove: (() => Promise<string | null>) | null;
  removing: boolean;
  share: ReactNode;
  startAt?: number;
  imported?: { outcome: ImportOutcome; before: MarketDraft; codeServer: GameServer | null } | null;
  held: HeldPrices;
  scanned: boolean;
  onBack: (() => void) | null;
  onClose: () => void;
}) {
  const t = useTranslations("marketBoard.share");
  const f = useTranslations("marketBoard.form");
  const board = useTranslations("marketBoard.board");
  const fb = useTranslations("friendBoard");
  const imp = useTranslations("uidImport");
  const serverName = useTranslations("server.names");
  const format = useSiteFormatter();
  const uid = useId();
  const [draft, setDraft] = useState<MarketDraft>(initial);
  const [importNote, setImportNote] = useState(imported);
  const [importUndone, setImportUndone] = useState(false);
  const [step, setStep] = useState(startAt);
  const [tried, setTried] = useState(-1);
  const [groupAt, setGroupAt] = useState<number | null>(null);
  const [cropQuery, setCropQuery] = useState("");
  const [moreCrops, setMoreCrops] = useState(false);
  const [query, setQuery] = useState("");
  const [customOpen, setCustomOpen] = useState(() => customPriceIds(initial, catalog.goods));
  const [shown, setShown] = useState(PICKER_PAGE);
  const [allPicked, setAllPicked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const draftServer: GameServer | null = isServer(draft.server) ? draft.server : null;
  const groups = useMemo(
    () => (draftServer && now !== null ? wantedGroups(catalog.periods, draftServer, now) : []),
    [catalog.periods, draftServer, now],
  );
  const chosen = Math.min(groupAt ?? closestGroup(groups, initial.prices), groups.length - 1);
  const group = useMemo(() => groups[chosen] ?? [], [groups, chosen]);
  const wantedCrops = group.flatMap((id) => catalog.crops.find((crop) => crop.id === id) ?? []);
  const otherCrops = useMemo(
    () => catalog.crops.filter((crop) => !group.includes(crop.id)),
    [catalog.crops, group],
  );
  const cropIndex = useMemo(() => prepareNames(otherCrops), [otherCrops]);
  const cropMatches = useMemo(() => matchNames(cropIndex, cropQuery), [cropIndex, cropQuery]);
  const pickedCrops = otherCrops.filter((crop) => draft.prices[crop.id] !== undefined);
  const guided = wantedCrops.length > 0;
  const cropsOpen = !guided || moreCrops || pickedCrops.length > 0;

  const goodsById = useMemo(
    () => new Map(catalog.goods.map((good) => [good.id, good])),
    [catalog.goods],
  );
  const goodsIndex = useMemo(() => prepareNames(catalog.goods), [catalog.goods]);
  const picked = draft.goods.flatMap((id) => goodsById.get(id) ?? []);
  const full = picked.length >= MAX_MARKET_GOODS;
  const searching = query.trim() !== "";
  const matches = useMemo(
    () =>
      searching ? matchNames(goodsIndex, query) : [],
    [searching, goodsIndex, query],
  );
  const remembered = recent
    .flatMap((id) => goodsById.get(id) ?? [])
    .filter((good) => !draft.goods.includes(good.id));
  const shelves = useMemo(() => groupGoodsByShelf(catalog.goods), [catalog.goods]);

  const cropNames = (ids: readonly string[]) =>
    format.list(
      catalog.crops.filter((crop) => ids.includes(crop.id)).map((crop) => crop.name),
      { type: "conjunction" },
    );
  const typedPrice = (crop: MarketCrop) => (draft.prices[crop.id] ?? "").trim();
  const heldHere = draft.starCode === initial.starCode ? held : [];
  const badCrop = (crop: MarketCrop) => typedPrice(crop) !== "" && !cropPriceFits(crop, typedPrice(crop), heldHere);
  const fromScan = scanned && holdsPrices(draft.prices, heldHere);
  const needed = fromScan ? [] : group;
  const unpriced = (crop: MarketCrop) => !fromScan && typedPrice(crop) === "";
  const checkDraft = () =>
    checkMarketDraft(
      fromScan ? { ...draft, prices: typedPrices(draft.prices) } : draft,
      catalog,
      needed,
      updating ? initial.starCode : null,
      heldHere,
    );
  const badGood = (good: MarketGood) => {
    if (!customOpen.has(good.id)) return false;
    const typed = (draft.goodPrices[good.id] ?? "").trim();
    return typed !== "" && !(Number(typed) >= 1 && Number(typed) <= goodPriceCeiling(good));
  };

  const shownPicked = allPicked
    ? picked
    : picked.filter((good, at) => at < PICKED_VISIBLE || badGood(good));

  const codeMismatch =
    importNote?.codeServer != null && starCodeConflict(draft.starCode, draft.server) !== null;
  const codeMismatchText = codeMismatch
    ? imp("codeServer", {
        typed: serverName(starCodeServer(draft.starCode) ?? "america"),
        server: draftServer ? serverName(draftServer) : "",
      })
    : null;

  function stepProblem(at: number): string | null {
    if (at === 0) {
      if (codeMismatchText) return codeMismatchText;
      const error = planetStepError(draft, updating ? initial.starCode : null);
      return error ? fb(`errors.${error as "code" | "server" | "nameLong" | "characters" | "mention" | "link"}`) : null;
    }
    if (at === 1) {
      const missing = missingWanted(draft, catalog, needed);
      if (missing.length > 0) return t("missing", { crops: cropNames(missing.map((crop) => crop.id)) });
      const wrong = [...wantedCrops, ...pickedCrops].find(
        (crop) => unpriced(crop) || badCrop(crop),
      );
      if (!wrong) return null;
      const key = typedPrice(wrong) === "" ? "priceMissing" : "priceRange";
      return t(`errors.${key}`, { name: wrong.name, min: wrong.min, max: wrong.max });
    }
    const wrong = picked.find(badGood);
    if (wrong) return t("errors.goodPrice", { name: wrong.name, max: goodPriceCeiling(wrong) });
    const check = checkDraft();
    if (check.ok) return null;
    if (check.error === "empty") return t("errors.empty");
    if (check.error === "tooMany") return t("errors.tooMany", { max: MAX_MARKET_GOODS });
    return t("errors.refused");
  }

  const problem = tried >= step ? stepProblem(step) : null;
  const rangeShownInline =
    step === 1 &&
    [...wantedCrops, ...pickedCrops].some(
      (crop) =>
        badCrop(crop) && problem === t("errors.priceRange", { name: crop.name, min: crop.min, max: crop.max }),
    );
  const shownProblem = problem === codeMismatchText || rangeShownInline ? null : problem;
  const pending = ready && step === 1 && guided && tried < 1 ? stepProblem(1) : null;

  function next() {
    setFailure(null);
    if (stepProblem(step)) {
      setTried(step);
      return;
    }
    setStep(step + 1);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (removing) return;
    if (step < STEPS.length - 1) {
      next();
      return;
    }
    const check = checkDraft();
    if (stepProblem(step) || !check.ok) {
      setTried(step);
      return;
    }
    setCustomOpen((open) => new Set([...open].filter((id) => !emptyCustom(id))));
    setBusy(true);
    const refused = await onSubmit(check.listing);
    setBusy(false);
    setFailure(refused);
  }

  function setPrice(crop: MarketCrop, typed: string, keepEmpty: boolean) {
    const prices = { ...draft.prices };
    const value = typed.replace(/\D/g, "").slice(0, 7);
    if (value === "" && !keepEmpty) delete prices[crop.id];
    else prices[crop.id] = value;
    setDraft({ ...draft, prices });
  }

  function toggleCrop(crop: MarketCrop) {
    const prices = { ...draft.prices };
    if (prices[crop.id] === undefined) prices[crop.id] = "";
    else delete prices[crop.id];
    setDraft({ ...draft, prices });
  }

  function toggleActive(good: MarketGood) {
    setDraft(toggleGood(draft, good));
    if (draft.goods.includes(good.id)) {
      setCustomOpen((open) => {
        const rest = new Set(open);
        rest.delete(good.id);
        return rest;
      });
    }
  }

  function emptyCustom(id: string): boolean {
    return (draft.goodPrices[id] ?? "").trim() === "";
  }

  function settleCustom(good: MarketGood) {
    if (!emptyCustom(good.id)) return;
    setDraft(resetPrice(draft, good));
    setCustomOpen((open) => {
      const rest = new Set(open);
      rest.delete(good.id);
      return rest;
    });
  }

  function toggleCustom(good: MarketGood) {
    const open = customOpen.has(good.id);
    if (open) setDraft(resetPrice(draft, good));
    setCustomOpen((held) => {
      const rest = new Set(held);
      if (open) rest.delete(good.id);
      else rest.add(good.id);
      return rest;
    });
  }

  const cropRow = (crop: MarketCrop, required: boolean) => {
    const wrong = badCrop(crop) || (tried >= 1 && unpriced(crop));
    const hintId = `${uid}-${crop.id}-hint`;
    return (
      <li
        key={crop.id}
        className={cn(
          "flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-ctl border-2 bg-paper px-2.5 py-2",
          wrong ? "border-tag-warning-ink" : "border-line",
        )}
      >
        <IconTile entity={cropArt(crop)} size="sm" />
        <label
          htmlFor={`${uid}-${crop.id}`}
          className="min-w-0 flex-1 leading-tight font-extrabold break-words"
        >
          {crop.name}
          <span id={hintId} className="block text-fine font-normal text-muted tabular-nums">
            {crop.min}–{crop.max}
            {required && ` · ${t("required")}`}
          </span>
        </label>
        <span className="flex flex-none items-center gap-1">
          <button
            type="button"
            aria-label={f("lower", { name: crop.name })}
            onClick={() => setPrice(crop, stepPrice(draft.prices[crop.id], crop, -1), true)}
            className={cn(roundButtonClasses(), "max-lg:size-11!")}
          >
            <Minus aria-hidden className="size-4" strokeWidth={3} />
          </button>
          <input
            id={`${uid}-${crop.id}`}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            enterKeyHint="next"
            placeholder={`${crop.min}–${crop.max}`}
            value={draft.prices[crop.id] ?? ""}
            required={required}
            aria-required={required}
            aria-invalid={wrong || undefined}
            aria-describedby={hintId}
            onChange={(event) => setPrice(crop, event.target.value, !required)}
            className={cn(PRICE_INPUT, "w-[4.5rem]")}
          />
          <button
            type="button"
            aria-label={f("raise", { name: crop.name })}
            onClick={() => setPrice(crop, stepPrice(draft.prices[crop.id], crop, 1), true)}
            className={cn(roundButtonClasses(), "max-lg:size-11!")}
          >
            <Plus aria-hidden className="size-4" strokeWidth={3} />
          </button>
          {!required && (
            <button
              type="button"
              onClick={() => toggleCrop(crop)}
              aria-label={t("removeNamed", { name: crop.name })}
              className={cn(roundButtonClasses(), "max-lg:size-11!")}
            >
              <X aria-hidden className="size-4" strokeWidth={3} />
            </button>
          )}
        </span>
        {badCrop(crop) && (
          <span className="w-full text-fine font-bold">
            {t("errors.priceRange", { name: crop.name, min: crop.min, max: crop.max })}
          </span>
        )}
      </li>
    );
  };

  const goodTile = (good: MarketGood) => {
    const pressed = draft.goods.includes(good.id);
    return (
      <li key={good.id}>
        <button
          type="button"
          aria-pressed={pressed}
          disabled={full && !pressed}
          aria-describedby={full && !pressed ? `${uid}-full` : undefined}
          onClick={() => toggleActive(good)}
          className={cn(
            "flex min-h-24 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-ctl border-2 px-1.5 py-2 text-center transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-55",
            pressed
              ? "border-pick bg-pick text-pick-ink"
              : "border-line bg-paper text-ink hover:border-line-strong",
          )}
        >
          <IconTile entity={artOf(good)} size="sm" />
          <span className="text-fine leading-tight font-extrabold break-words">{good.name}</span>
          {good.price ? (
            <span className="text-fine tabular-nums">{t("priceFixed", { price: format.number(good.price) })}</span>
          ) : null}
        </button>
      </li>
    );
  };

  const labelClasses = "flex min-w-0 flex-col gap-1 text-small font-bold";
  const stepTitle = [f("planet"), t("cropsTitle"), t("goodsTitle")][step];
  const last = step === STEPS.length - 1;
  const untilChange =
    draftServer && now !== null
      ? timeLeft(nextTurn(draftServer, PRICE_CHANGE_LOCAL_HOURS, now), now)
      : null;

  return (
    <Modal onClose={onClose} label={t("title")} className="items-end justify-center sm:items-center sm:p-6">
      <form
        onSubmit={submit}
        noValidate
        className="on-sheet flex h-dvh w-full flex-col bg-sheet text-ink sm:h-auto sm:max-h-[90dvh] sm:max-w-[40rem] sm:rounded-panel sm:border sm:border-line sm:shadow-pop"
      >
        <header className="flex flex-none items-start gap-3 px-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3 sm:px-5 sm:pt-5">
          <div className="min-w-0 flex-1">
            <h2 className="text-headline leading-tight">{updating ? t("update") : t("title")}</h2>
            <p className="mt-0.5 text-fine font-bold text-muted">
              {f("step", { step: step + 1, total: STEPS.length })}
              <span aria-hidden> · </span>
              {stepTitle}
            </p>
            <div aria-hidden className="mt-2 grid grid-cols-3 gap-1.5">
              {STEPS.map((name, at) => (
                <span
                  key={name}
                  className={cn("h-1.5 rounded-ctl", at <= step ? "bg-action" : "bg-panel-edge")}
                />
              ))}
            </div>
          </div>
          <SheetClose onClose={onClose} />
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 pb-4 sm:px-5">
          {!ready && (
            <p role="status" className="text-small text-muted">
              {fb("checking")}
            </p>
          )}
          {ready && importUndone && !importNote && (
            <div className="mb-3">
              <ImportNotice phase={{ kind: "undone" }} />
            </div>
          )}
          {ready && importNote && (
            <div className="mb-3">
              <ImportNotice
                phase={{
                  kind: "done",
                  outcome: draft === initial ? importNote.outcome : { ...importNote.outcome, undo: undefined, listing: undefined },
                }}
                onUndo={() => {
                  importNote.outcome.undo?.();
                  setDraft(importNote.before);
                  setStep(0);
                  setImportNote(null);
                  setImportUndone(true);
                }}
              />
            </div>
          )}
          {ready && step === 0 && (
            <div className="flex flex-col gap-3">
              {codeMismatchText && <Notice tone="error">{codeMismatchText}</Notice>}
              <label className={labelClasses}>
                {fb("starCode")}
                <StarCodeInput
                  value={draft.starCode}
                  server={starCodeShownServer(draft.starCode, draft.server)}
                  onCode={(code, server) => setDraft({ ...draft, starCode: code, server: server ?? draft.server })}
                  enterKeyHint="next"
                  required
                  className="h-12 font-display text-lead font-extrabold tracking-wide sm:h-12 sm:text-lead"
                />
                <span className="text-fine font-normal text-muted">{fb("starCodeHint")}</span>
              </label>
              <div className={labelClasses}>
                <span className="max-sm:hidden">{fb("server")}</span>
                <Segmented
                  legend={fb("server")}
                  name={`${uid}-server`}
                  value={draft.server}
                  onChange={(server) => setDraft({ ...draft, server, starCode: retargetStarCode(draft.starCode, server) })}
                  options={SERVERS.map((id) => ({ value: id as string, label: serverName(id) }))}
                  className="max-sm:hidden"
                />
                <label className="flex flex-col gap-1 sm:hidden">
                  {fb("server")}
                  <Select
                    value={draft.server}
                    onChange={(event) =>
                      setDraft({ ...draft, server: event.target.value, starCode: retargetStarCode(draft.starCode, event.target.value) })
                    }
                    required
                  >
                    <option value="">{fb("chooseServer")}</option>
                    {SERVERS.map((id) => (
                      <option key={id} value={id}>
                        {serverName(id)}
                      </option>
                    ))}
                  </Select>
                </label>
              </div>
              <label className={labelClasses}>
                <span className="flex items-baseline justify-between gap-2">
                  {fb("name")}
                  <span className="text-fine font-bold text-muted tabular-nums">
                    {textLength(tidyText(draft.name))}/{FRIEND_NAME_MAX}
                  </span>
                </span>
                <TextInput
                  value={draft.name}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  maxLength={FRIEND_NAME_MAX * 3}
                  autoComplete="off"
                  enterKeyHint="next"
                />
              </label>
              <p className="text-fine text-muted">{t("remembered")}</p>
            </div>
          )}

          {ready && step === 1 && (
            <div className="flex flex-col gap-3">
              <p className="text-small text-muted">
                {t("cropsHint")}
                {untilChange && (
                  <span className="font-bold tabular-nums"> {board("pricesChangeIn", untilChange)}</span>
                )}
              </p>
              {catalog.crops.length === 0 && <p className="text-small">{t("noCatalog")}</p>}
              {groups.length > 1 && (
                <Segmented
                  legend={t("whichGroup")}
                  name={`${uid}-group`}
                  value={String(chosen)}
                  onChange={(value) => setGroupAt(Number(value))}
                  options={groups.map((each, at) => ({ value: String(at), label: cropNames(each) }))}
                  className="grid-flow-row"
                />
              )}
              {guided && (
                <ul className="flex flex-col gap-2">{wantedCrops.map((crop) => cropRow(crop, true))}</ul>
              )}
              {pickedCrops.length > 0 && (
                <ul className="flex flex-col gap-2">{pickedCrops.map((crop) => cropRow(crop, false))}</ul>
              )}
              {guided && pickedCrops.length === 0 && otherCrops.length > 0 && (
                <div>
                  <Button
                    variant="quiet"
                    size="sm"
                    aria-expanded={moreCrops}
                    onClick={() => setMoreCrops(!moreCrops)}
                    className="min-h-11!"
                  >
                    {f("otherCrops")}
                  </Button>
                </div>
              )}
              {cropsOpen && otherCrops.length > 0 && (
                <div className="flex flex-col gap-2">
                  <TextInput
                    type="search"
                    value={cropQuery}
                    onChange={(event) => setCropQuery(event.target.value)}
                    placeholder={t("cropsSearch")}
                    aria-label={t("cropsSearch")}
                    autoComplete="off"
                    enterKeyHint="search"
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.preventDefault();
                    }}
                  />
                  {cropMatches.length === 0 && <p className="text-small text-muted">{t("noMatch")}</p>}
                  <div className="flex flex-wrap gap-1.5">
                    {cropMatches.map((crop) => {
                      const pressed = draft.prices[crop.id] !== undefined;
                      return (
                        <button
                          key={crop.id}
                          type="button"
                          aria-pressed={pressed}
                          onClick={() => toggleCrop(crop)}
                          className={cn(chipClasses({ pressed, roomy: true }), "min-h-11 pl-1.5")}
                        >
                          <IconTile entity={cropArt(crop)} size="xs" />
                          {crop.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {ready && step === 2 && (
            <div className="flex flex-col gap-3">
              <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-small text-muted">
                <span>{t("goodsHint")}</span>
                <span className="font-bold tabular-nums">
                  {t("goodsCount", { count: picked.length, max: MAX_MARKET_GOODS })}
                </span>
              </p>
              {full && (
                <p id={`${uid}-full`} role="status" className="text-small font-bold">
                  {t("goodsFull", { max: MAX_MARKET_GOODS })}
                </p>
              )}
              {picked.length > 0 && (
                <div className="flex flex-col gap-2">
                  <p id={`${uid}-picked`} className="text-fine font-extrabold">
                    {t("goodsPicked")}
                  </p>
                  <ul className="flex flex-col gap-2" aria-labelledby={`${uid}-picked`}>
                    {shownPicked.map((good) => {
                      const custom = customOpen.has(good.id);
                      const wrong = custom && badGood(good);
                      return (
                        <li
                          key={good.id}
                          className={cn(
                            "flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-ctl border-2 bg-paper px-2.5 py-1.5",
                            wrong ? "border-tag-warning-ink" : "border-line",
                          )}
                        >
                          <IconTile entity={artOf(good)} size="sm" />
                          <span className="min-w-0 flex-1 leading-tight font-extrabold break-words">
                            {good.name}
                            {!custom && good.price ? (
                              <span className="block text-fine font-normal text-muted tabular-nums">
                                {t("priceFixed", { price: format.number(good.price) })}
                              </span>
                            ) : null}
                          </span>
                          {custom && (
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              autoComplete="off"
                              aria-label={t("goodPrice", { name: good.name })}
                              aria-invalid={wrong || undefined}
                              value={draft.goodPrices[good.id] ?? ""}
                              onChange={(event) => setDraft(setCustomPrice(draft, good, event.target.value))}
                              onBlur={() => settleCustom(good)}
                              className={cn(PRICE_INPUT, "w-24")}
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => toggleActive(good)}
                            aria-label={t("removeNamed", { name: good.name })}
                            className={cn(roundButtonClasses(), "max-lg:size-11!")}
                          >
                            <X aria-hidden className="size-4" strokeWidth={3} />
                          </button>
                          <Button
                            variant="quiet"
                            size="sm"
                            aria-expanded={custom}
                            onClick={() => toggleCustom(good)}
                            className="min-h-11! w-full justify-start"
                          >
                            {custom ? t("usualPrice") : t("differentPrice")}
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              {picked.length > PICKED_VISIBLE && (
                <div>
                  <Button
                    variant="quiet"
                    size="sm"
                    aria-expanded={allPicked}
                    className="min-h-11!"
                    onClick={() => setAllPicked(!allPicked)}
                  >
                    {allPicked ? t("showFewerPicked") : t("showAllPicked", { count: picked.length })}
                  </Button>
                </div>
              )}
              <TextInput
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setShown(PICKER_PAGE);
                }}
                placeholder={t("goodsSearch")}
                aria-label={t("goodsSearch")}
                autoComplete="off"
                enterKeyHint="search"
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.preventDefault();
                }}
              />
              {searching && matches.length === 0 && (
                <p className="text-small text-muted">{t("noMatch")}</p>
              )}
              {searching && matches.length > 0 && (
                <>
                  <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {matches.slice(0, shown).map(goodTile)}
                  </ul>
                  {matches.length > shown && (
                    <div>
                      <Button
                        variant="quiet"
                        size="sm"
                        className="min-h-11!"
                        onClick={() => setShown(shown + PICKER_PAGE)}
                      >
                        {t("showMore")}
                      </Button>
                    </div>
                  )}
                </>
              )}
              {!searching && remembered.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <p className="text-fine font-extrabold">{t("recent")}</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {remembered.map((good) => (
                      <li key={good.id}>
                        <button
                          type="button"
                          disabled={full}
                          onClick={() => toggleActive(good)}
                          aria-label={t("addNamed", { name: good.name })}
                          className={cn(
                            chipClasses({ roomy: true }),
                            "min-h-11 pl-1.5 disabled:opacity-55",
                          )}
                        >
                          <IconTile entity={artOf(good)} size="xs" />
                          {good.name}
                          <Plus aria-hidden className="size-3.5" strokeWidth={3} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {!searching &&
                shelves.map((shelf) => (
                  <section key={shelf.shelf} className="flex flex-col gap-1.5">
                    <h3 className="flex flex-wrap items-baseline justify-between gap-x-3 text-small font-extrabold">
                      {shelf.shelf}
                      {shelf.perDay ? (
                        <span className="text-fine font-normal text-muted">
                          {t("shelfPerDay", { count: shelf.perDay })}
                        </span>
                      ) : null}
                    </h3>
                    <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                      {shelf.goods.map(goodTile)}
                    </ul>
                  </section>
                ))}
            </div>
          )}
          {updating && step === 0 && share}
        </div>

        <footer className="flex flex-none flex-col gap-2 border-t border-line bg-sheet px-3.5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:rounded-b-panel sm:px-5 sm:pb-5">
          {(shownProblem || failure) && <Notice tone="error">{shownProblem ?? failure}</Notice>}
          {pending && (
            <p id={`${uid}-pending`} className="text-small font-bold">
              {pending}
            </p>
          )}
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => (step === 0 ? (onBack ?? onClose)() : setStep(step - 1))}
              className="min-h-12"
            >
              {step === 0 && !onBack ? t("cancel") : f("back")}
            </Button>
            <Button
              type="submit"
              disabled={busy || removing || !ready || pending !== null}
              aria-describedby={pending ? `${uid}-pending` : undefined}
              className="min-h-12 flex-1"
            >
              {busy ? fb("saving") : last ? (updating ? t("update") : t("post")) : f("next")}
            </Button>
          </div>
          {updating && step === 0 && <RemoveListing onRemove={onRemove} removing={removing} saving={busy} />}
        </footer>
      </form>
    </Modal>
  );
}
