"use client";

import {
  useEffect,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { ChevronDown, Plus, RefreshCw, X } from "lucide-react";
import { useAccount } from "@/app/components/account/account-store";
import { Notice } from "@/app/components/contribute/shared";
import { setServer, useServer } from "@/app/components/server/server-store";
import { roundButtonClasses, useAddressState } from "@/app/components/tools/calculator-parts";
import { ConfirmButton, CopyCode } from "@/app/components/tools/FriendBoard";
import { MarketSearch } from "@/app/components/tools/MarketSearch";
import {
  saveMarketMemory,
  useMarketMemory,
  useMinuteClock,
} from "@/app/components/tools/market-store";
import {
  Badge,
  Button,
  IconTile,
  Select,
  Status,
  Tag,
  TextInput,
  chipClasses,
} from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { SERVERS, isServer, type GameServer } from "@/lib/daily-reset";
import {
  ApiError,
  editorApi,
  type MarketBoardData,
  type MarketCropEntry,
  type MarketPlanet,
  type MarketShopEntry,
  type OwnFriendCard,
  type OwnMarketListing,
} from "@/lib/editor-api";
import { entityHref } from "@/lib/entity-links";
import { FRIEND_NAME_MAX, textLength, tidyText } from "@/lib/friend-card";
import { localize } from "@/lib/localize";
import {
  MARKET_VIEWS,
  MAX_MARKET_GOODS,
  PRICE_CHANGE_LOCAL_HOURS,
  RESET_LOCAL_HOURS,
  SHARE_ANCHOR,
  SHARE_ANCHORS,
  buildMarketSearch,
  checkMarketDraft,
  closestGroup,
  cropArt,
  cropPriceFits,
  goodPriceCeiling,
  missingWanted,
  nextTurn,
  readMarketAddress,
  rememberGoods,
  timeLeft,
  wantedGroups,
  writeMarketAddress,
  type MarketAddress,
  type MarketCatalog,
  type MarketCrop,
  type MarketDraft,
  type MarketListingFields,
  type MarketGood,
  type MarketMemory,
  type MarketView,
} from "@/lib/market-board";
import { matchNames, prepareNames } from "@/lib/profit";
import type { EntityKind } from "@/types/game-data";

const OFFERS_SHOWN = 3;
const PICKER_PAGE = 8;
const CROP_PAGE = 12;
const HASH_EVENT = "hashchange";

interface FormNotice {
  tone: "done" | "error";
  text: string;
}

function artOf(item: { id: string; kind: EntityKind; icon?: string } | null | undefined) {
  if (!item) return undefined;
  return { id: item.id, kind: item.kind, ...(item.icon ? { icon: item.icon } : {}) };
}

function subscribeHash(onChange: () => void): () => void {
  window.addEventListener(HASH_EVENT, onChange);
  return () => window.removeEventListener(HASH_EVENT, onChange);
}

function useShareHash(): { open: boolean; clear: () => void } {
  const hash = useSyncExternalStore(
    subscribeHash,
    () => window.location.hash,
    () => "",
  );
  const open = SHARE_ANCHORS.includes(hash);
  useEffect(() => {
    if (open && hash !== `#${SHARE_ANCHOR}`) {
      document.getElementById(SHARE_ANCHOR)?.scrollIntoView();
    }
  }, [open, hash]);
  return {
    open,
    clear: () => {
      if (!SHARE_ANCHORS.includes(window.location.hash)) return;
      const { pathname, search } = window.location;
      window.history.replaceState(window.history.state, "", `${pathname}${search}`);
      window.dispatchEvent(new Event(HASH_EVENT));
    },
  };
}

function useMoney(currency: string | null): (amount: number) => string {
  const t = useTranslations("profit");
  const format = useFormatter();
  const coin = currency ?? t("dough");
  return (amount) => t("amount", { amount: format.number(amount), currency: coin });
}

function useAge(now: number | null): (savedAt: string) => string {
  const format = useFormatter();
  return (savedAt) => {
    const saved = new Date(savedAt).getTime();
    return now === null ? "" : format.relativeTime(Math.min(saved, now), now);
  };
}

function useSaveErrorText(): (error: unknown) => string {
  const t = useTranslations("marketBoard.share.errors");
  const fb = useTranslations("friendBoard.errors");
  return (error) => {
    if (!(error instanceof ApiError)) return fb("failed");
    if (error.status === 429) return fb("slow");
    if (error.status === 422) return error.message || t("refused");
    return fb("failed");
  };
}

function Countdown({
  server,
  hours,
  now,
  messageKey,
}: {
  server: GameServer;
  hours: readonly number[];
  now: number | null;
  messageKey: "pricesChangeIn" | "restocksIn";
}) {
  const t = useTranslations("marketBoard.board");
  if (now === null) return <span className="min-h-5" />;
  return (
    <span role="timer" className="text-fine font-bold text-muted tabular-nums">
      {t(messageKey, timeLeft(nextTurn(server, hours, now), now))}
    </span>
  );
}

function PlanetRow({
  planet,
  detail,
  age,
  mine,
  admin,
  onRemove,
}: {
  planet: MarketPlanet;
  detail?: ReactNode;
  age: string;
  mine: boolean;
  admin: boolean;
  onRemove: (listingId: string) => void;
}) {
  const fb = useTranslations("friendBoard");
  return (
    <li className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
      <CopyCode code={planet.starCode} />
      <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-fine text-muted">
        {detail}
        {planet.name && <span className="min-w-0 font-bold break-words text-ink">{planet.name}</span>}
        <span>{age}</span>
        {mine && <Status kind="added">{fb("mine")}</Status>}
      </span>
      {admin && (
        <ConfirmButton
          label={fb("remove")}
          confirmLabel={fb("removeYes")}
          cancelLabel={fb("keep")}
          onConfirm={() => onRemove(planet.listingId)}
        />
      )}
    </li>
  );
}

interface RowTools {
  locale: Locale;
  money: (amount: number) => string;
  age: (savedAt: string) => string;
  ownId: string | null;
  admin: boolean;
  onRemove: (listingId: string) => void;
}

function CropCard({ entry, tools }: { entry: MarketCropEntry; tools: RowTools }) {
  const t = useTranslations("marketBoard.board");
  const [all, setAll] = useState(false);
  const name = localize(entry.name, tools.locale);
  const offers = all ? entry.offers : entry.offers.slice(0, OFFERS_SHOWN);
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-ctl border-2 border-line bg-paper p-2.5">
      <div className="flex items-center gap-2.5">
        <IconTile entity={cropArt(entry)} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            {entry.entity ? (
              <Link href={entityHref(entry.entity)} className="link leading-tight font-extrabold">
                {name}
              </Link>
            ) : (
              <span className="leading-tight font-extrabold">{name}</span>
            )}
            {entry.wanted && <Status kind="verified">{t("wanted")}</Status>}
          </span>
          <span className="block text-fine text-muted tabular-nums">
            {t("range", { min: entry.min, max: entry.max })}
          </span>
        </span>
        <span className="flex flex-none flex-col items-end gap-0.5">
          <span className="font-display text-lead leading-none font-extrabold tabular-nums">
            {tools.money(entry.best)}
          </span>
          {entry.best >= entry.max ? (
            <Tag className="bg-tag-positive text-tag-positive-ink">{t("topPrice")}</Tag>
          ) : (
            <span className="text-fine text-muted">{t("best")}</span>
          )}
        </span>
      </div>
      <ul className="flex flex-col gap-1.5">
        {offers.map((offer) => (
          <PlanetRow
            key={offer.listingId}
            planet={offer}
            detail={<b className="text-ink tabular-nums">{tools.money(offer.price)}</b>}
            age={tools.age(offer.savedAt)}
            mine={offer.listingId === tools.ownId}
            admin={tools.admin}
            onRemove={tools.onRemove}
          />
        ))}
      </ul>
      {entry.offers.length > OFFERS_SHOWN && (
        <div>
          <Button variant="quiet" size="sm" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? t("showFewer") : t("showAll", { count: entry.offers.length })}
          </Button>
        </div>
      )}
    </li>
  );
}

function GoodCard({
  entry,
  open,
  onToggle,
  tools,
}: {
  entry: MarketShopEntry;
  open: boolean;
  onToggle: () => void;
  tools: RowTools;
}) {
  const t = useTranslations("marketBoard.board");
  const uid = useId();
  const name = localize(entry.name, tools.locale);
  return (
    <li
      className={cn(
        "min-w-0 rounded-ctl border-2 border-line bg-paper",
        open && "border-line-strong sm:col-span-2",
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${uid}-planets`}
        onClick={onToggle}
        className="flex min-h-14 w-full cursor-pointer items-center gap-2.5 rounded-ctl px-2.5 py-1.5 text-left"
      >
        <IconTile entity={artOf(entry)} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block leading-tight font-extrabold break-words">{name}</span>
          <span className="flex flex-wrap items-baseline gap-x-1.5 text-fine text-muted tabular-nums">
            {entry.best !== null && (
              <b className="text-ink">{t("from", { price: tools.money(entry.best) })}</b>
            )}
            {entry.price !== null &&
              (entry.best === null ? (
                tools.money(entry.price)
              ) : entry.best < entry.price ? (
                <s>{tools.money(entry.price)}</s>
              ) : null)}
          </span>
        </span>
        <Badge>{t("planets", { count: entry.planets })}</Badge>
        <ChevronDown
          aria-hidden
          className={cn("size-4 flex-none transition-transform duration-150", open && "rotate-180")}
          strokeWidth={3}
        />
      </button>
      {open && (
        <div id={`${uid}-planets`} className="flex flex-col gap-2 px-2.5 pb-2.5">
          <ul className="flex flex-col gap-1.5">
            {entry.offers.map((offer) => (
              <PlanetRow
                key={offer.listingId}
                planet={offer}
                detail={
                  offer.price === null ? undefined : (
                    <b className="text-ink tabular-nums">{tools.money(offer.price)}</b>
                  )
                }
                age={tools.age(offer.savedAt)}
                mine={offer.listingId === tools.ownId}
                admin={tools.admin}
                onRemove={tools.onRemove}
              />
            ))}
          </ul>
          <p className="text-fine">
            <Link href={entityHref(entry)} className="link">
              {name}
            </Link>
          </p>
        </div>
      )}
    </li>
  );
}

function draftOf(
  own: OwnMarketListing | null,
  memory: MarketMemory,
  friend: OwnFriendCard | null,
  server: GameServer,
): MarketDraft {
  if (own) {
    return {
      starCode: own.starCode,
      server: own.server,
      name: own.name,
      prices: Object.fromEntries(own.crops.map((crop) => [crop.id, String(crop.price)])),
      goods: own.shop,
      goodPrices: Object.fromEntries(
        Object.entries(own.shopPrices ?? {}).map(([id, price]) => [id, String(price)]),
      ),
    };
  }
  return {
    starCode: memory.starCode || friend?.starCode || "",
    server: memory.server || friend?.server || server,
    name: memory.name || friend?.name || "",
    prices: {},
    goods: [],
    goodPrices: {},
  };
}

function ShareForm({
  catalog,
  initial,
  updating,
  recent,
  now,
  onSubmit,
  onCancel,
}: {
  catalog: MarketCatalog;
  initial: MarketDraft;
  updating: boolean;
  recent: readonly string[];
  now: number | null;
  onSubmit: (listing: MarketListingFields) => Promise<string | null>;
  onCancel: () => void;
}) {
  const t = useTranslations("marketBoard.share");
  const board = useTranslations("marketBoard.board");
  const fb = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const format = useFormatter();
  const uid = useId();
  const [draft, setDraft] = useState<MarketDraft>(initial);
  const [groupAt, setGroupAt] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PICKER_PAGE);
  const [cropQuery, setCropQuery] = useState("");
  const [allCrops, setAllCrops] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<FormNotice | null>(null);

  const goodsById = useMemo(
    () => new Map(catalog.goods.map((good) => [good.id, good])),
    [catalog.goods],
  );
  const index = useMemo(() => prepareNames(catalog.goods), [catalog.goods]);
  const picked = draft.goods.flatMap((id) => goodsById.get(id) ?? []);
  const full = picked.length >= MAX_MARKET_GOODS;
  const searching = query.trim() !== "";
  const matches = useMemo(
    () => (searching ? matchNames(index, query, (good) => !draft.goods.includes(good.id)) : []),
    [searching, index, query, draft.goods],
  );
  const remembered = recent
    .flatMap((id) => goodsById.get(id) ?? [])
    .filter((good) => !draft.goods.includes(good.id));
  const draftServer = isServer(draft.server) ? draft.server : null;
  const groups = useMemo(
    () => (draftServer && now !== null ? wantedGroups(catalog.periods, draftServer, now) : []),
    [catalog.periods, draftServer, now],
  );
  const chosen = Math.min(groupAt ?? closestGroup(groups, initial.prices), groups.length - 1);
  const group = useMemo(() => groups[chosen] ?? [], [groups, chosen]);
  const wantedCrops = catalog.crops.filter((crop) => group.includes(crop.id));
  const otherCrops = useMemo(
    () => catalog.crops.filter((crop) => !group.includes(crop.id)),
    [catalog.crops, group],
  );
  const cropIndex = useMemo(() => prepareNames(otherCrops), [otherCrops]);
  const cropMatches = useMemo(() => matchNames(cropIndex, cropQuery), [cropIndex, cropQuery]);
  const guided = wantedCrops.length > 0;
  const cropPage = guided ? 0 : CROP_PAGE;
  const cropChips =
    allCrops || cropQuery.trim() !== "" ? cropMatches : cropMatches.slice(0, cropPage);
  const pickedCrops = otherCrops.filter((crop) => draft.prices[crop.id] !== undefined);
  const missing = missingWanted(draft, catalog, group);
  const cropNames = (ids: readonly string[]) =>
    format.list(
      catalog.crops.filter((crop) => ids.includes(crop.id)).map((crop) => crop.name),
      { type: "conjunction" },
    );
  const missingText = (crops: readonly MarketCrop[]) =>
    t("missing", { crops: cropNames(crops.map((crop) => crop.id)) });

  function setPrice(crop: MarketCrop, typed: string, keepEmpty: boolean) {
    const prices = { ...draft.prices };
    const value = typed.replace(/\D/g, "").slice(0, 7);
    if (value === "" && !keepEmpty) delete prices[crop.id];
    else prices[crop.id] = value;
    setDraft({ ...draft, prices });
  }

  const unfit = wantedCrops.filter(
    (crop) => (draft.prices[crop.id] ?? "").trim() !== "" && !cropPriceFits(crop, draft.prices[crop.id]),
  );
  const blocked = missing.length > 0 || unfit.length > 0;

  const priceRow = (crop: MarketCrop, needed: boolean, removable: boolean) => (
    <li
      key={crop.id}
      className={cn(
        "flex min-h-14 flex-wrap items-center gap-x-2.5 gap-y-1 rounded-ctl border-2 bg-paper px-2.5 py-1.5",
        needed ? "border-tag-warning-ink" : "border-line",
      )}
    >
      <IconTile entity={cropArt(crop)} size="sm" />
      <label
        htmlFor={`${uid}-${crop.id}`}
        className="min-w-0 flex-1 leading-tight font-extrabold break-words"
      >
        {crop.name}
        <span className="block text-fine font-normal text-muted tabular-nums">
          {crop.min}–{crop.max}
        </span>
      </label>
      <input
        id={`${uid}-${crop.id}`}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        placeholder={`${crop.min}–${crop.max}`}
        value={draft.prices[crop.id] ?? ""}
        required={!removable}
        aria-required={!removable}
        aria-invalid={needed || undefined}
        aria-describedby={removable ? undefined : `${uid}-${crop.id}-needed`}
        onChange={(event) => setPrice(crop, event.target.value, removable)}
        className="h-10 w-24 min-w-0 rounded-full border-2 border-line bg-paper px-2 text-center text-base font-extrabold text-ink tabular-nums placeholder:font-normal placeholder:text-muted hover:border-line-strong"
      />
      {removable && (
        <button
          type="button"
          onClick={() => toggleCrop(crop)}
          aria-label={t("removeNamed", { name: crop.name })}
          className={roundButtonClasses()}
        >
          <X aria-hidden className="size-4" strokeWidth={3} />
        </button>
      )}
      {!removable && (
        <span
          id={`${uid}-${crop.id}-needed`}
          className={cn("w-full text-fine", needed ? "font-bold" : "text-muted")}
        >
          {needed
            ? t("errors.priceRange", { name: crop.name, min: crop.min, max: crop.max })
            : t("required")}
        </span>
      )}
    </li>
  );

  const set = (field: "starCode" | "server" | "name") => (event: { target: { value: string } }) =>
    setDraft({ ...draft, [field]: event.target.value });

  function toggleCrop(crop: MarketCrop) {
    const prices = { ...draft.prices };
    if (prices[crop.id] === undefined) prices[crop.id] = "";
    else delete prices[crop.id];
    setDraft({ ...draft, prices });
  }

  function addGood(good: MarketGood) {
    if (full || draft.goods.includes(good.id)) return;
    setDraft({
      ...draft,
      goods: [...draft.goods, good.id],
      goodPrices: { ...draft.goodPrices, [good.id]: good.price ? String(good.price) : "" },
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const check = checkMarketDraft(draft, catalog, group);
    if (!check.ok) {
      const { error, crop } = check;
      const priced = { name: crop?.name ?? "", min: crop?.min ?? 0, max: crop?.max ?? 0 };
      let text: string;
      if (error === "priceMissing" || error === "priceRange") text = t(`errors.${error}`, priced);
      else if (error === "wantedMissing") text = missingText(check.missing ?? []);
      else if (error === "goodPrice") {
        const good = check.good;
        text = t("errors.goodPrice", {
          name: good?.name ?? "",
          max: good ? goodPriceCeiling(good) : 0,
        });
      }
      else if (error === "empty") text = t("errors.empty");
      else if (error === "tooMany") text = t("errors.tooMany", { max: MAX_MARKET_GOODS });
      else text = fb(`errors.${error}`);
      setNotice({ tone: "error", text });
      return;
    }
    setBusy(true);
    const failure = await onSubmit(check.listing);
    setBusy(false);
    if (failure) setNotice({ tone: "error", text: failure });
  }

  const labelClasses = "flex min-w-0 flex-col gap-1 text-small font-bold";
  const goodRow = (good: MarketGood) => (
    <li
      key={good.id}
      className="flex min-h-12 items-center gap-2.5 rounded-ctl border-2 border-line bg-paper px-2.5 py-1"
    >
      <IconTile entity={artOf(good)} size="xs" />
      <span className="min-w-0 flex-1">
        <span className="block leading-tight font-extrabold break-words">{good.name}</span>
        <span className="block text-fine text-muted">{good.shelf}</span>
      </span>
      <button
        type="button"
        disabled={full}
        onClick={() => addGood(good)}
        aria-label={t("addNamed", { name: good.name })}
        className={roundButtonClasses()}
      >
        <Plus aria-hidden className="size-4" strokeWidth={3} />
      </button>
    </li>
  );

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className={labelClasses}>
          {fb("starCode")}
          <TextInput
            value={draft.starCode}
            onChange={set("starCode")}
            maxLength={40}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            required
          />
        </label>
        <label className={labelClasses}>
          {fb("server")}
          <Select value={draft.server} onChange={set("server")} required>
            <option value="">{fb("chooseServer")}</option>
            {SERVERS.map((server) => (
              <option key={server} value={server}>
                {serverName(server)}
              </option>
            ))}
          </Select>
        </label>
        <label className={labelClasses}>
          <span className="flex items-baseline justify-between gap-2">
            {fb("name")}
            <span className="text-fine font-bold text-muted tabular-nums">
              {textLength(tidyText(draft.name))}/{FRIEND_NAME_MAX}
            </span>
          </span>
          <TextInput
            value={draft.name}
            onChange={set("name")}
            maxLength={FRIEND_NAME_MAX * 3}
            autoComplete="off"
          />
        </label>
      </div>

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="text-lead font-extrabold">{t("cropsTitle")}</legend>
        <p className="flex flex-wrap items-baseline gap-x-2 text-fine text-muted">
          {t("cropsHint")}
          {draftServer && (
            <Countdown
              server={draftServer}
              hours={PRICE_CHANGE_LOCAL_HOURS}
              now={now}
              messageKey="pricesChangeIn"
            />
          )}
        </p>
        {catalog.crops.length === 0 && <p className="text-small text-muted">{t("noCatalog")}</p>}
        {groups.length > 1 && (
          <fieldset className="flex min-w-0 flex-col gap-1.5">
            <legend className="text-fine font-extrabold">{t("whichGroup")}</legend>
            <div className="flex flex-wrap gap-1.5">
              {groups.map((each, at) => (
                <label
                  key={each.join()}
                  className={cn(
                    chipClasses({ roomy: true }),
                    "has-[:checked]:border-action-press has-[:checked]:bg-action has-[:checked]:text-action-ink",
                    "has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
                    "h-auto min-h-10 py-1 whitespace-normal",
                  )}
                >
                  <input
                    type="radio"
                    name={`${uid}-group`}
                    checked={chosen === at}
                    onChange={() => setGroupAt(at)}
                    className="sr-only"
                  />
                  {cropNames(each)}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {guided && (
          <>
            <p className="text-fine font-extrabold">{board("wanted")}</p>
            <ul className="grid gap-2 sm:grid-cols-3">
              {wantedCrops.map((crop) =>
                priceRow(crop, unfit.some((each) => each.id === crop.id), false),
              )}
            </ul>
          </>
        )}
        {(!guided || allCrops) && otherCrops.length > CROP_PAGE && (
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
        )}
        {otherCrops.length > 0 && cropQuery.trim() !== "" && cropChips.length === 0 && (
          <p className="text-small text-muted">{t("noMatch")}</p>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          {cropChips.map((crop) => {
            const pressed = draft.prices[crop.id] !== undefined;
            return (
              <button
                key={crop.id}
                type="button"
                aria-pressed={pressed}
                onClick={() => toggleCrop(crop)}
                className={cn(chipClasses({ pressed, roomy: true }), "pl-1.5")}
              >
                <IconTile entity={cropArt(crop)} size="xs" />
                {crop.name}
              </button>
            );
          })}
          {cropQuery.trim() === "" && otherCrops.length > cropPage && (
            <Button
              variant="quiet"
              size="sm"
              aria-expanded={allCrops}
              onClick={() => setAllCrops(!allCrops)}
            >
              {allCrops ? board("showFewer") : t("showMore")}
            </Button>
          )}
        </div>
        {pickedCrops.length > 0 && (
          <ul className="grid gap-2 sm:grid-cols-2">
            {pickedCrops.map((crop) => priceRow(crop, false, true))}
          </ul>
        )}
      </fieldset>

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="flex w-full flex-wrap items-baseline justify-between gap-2 text-lead font-extrabold">
          {t("goodsTitle")}
          <span className="text-fine font-bold text-muted tabular-nums">
            {t("goodsCount", { count: picked.length, max: MAX_MARKET_GOODS })}
          </span>
        </legend>
        <p className="text-fine text-muted">{t("goodsHint")}</p>
        {picked.length > 0 && (
          <ul className="grid gap-2 sm:grid-cols-2">
            {picked.map((good) => (
              <li
                key={good.id}
                className="flex min-h-14 items-center gap-2.5 rounded-ctl border-2 border-line bg-paper px-2.5 py-1.5"
              >
                <IconTile entity={artOf(good)} size="sm" />
                <span className="min-w-0 flex-1 leading-tight font-extrabold break-words">
                  {good.name}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  aria-label={t("goodPrice", { name: good.name })}
                  value={draft.goodPrices[good.id] ?? ""}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      goodPrices: {
                        ...draft.goodPrices,
                        [good.id]: event.target.value.replace(/\D/g, "").slice(0, 7),
                      },
                    })
                  }
                  className="h-10 w-24 min-w-0 rounded-full border-2 border-line bg-paper px-2 text-center text-base font-extrabold text-ink tabular-nums hover:border-line-strong"
                />
                <button
                  type="button"
                  onClick={() =>
                    setDraft({ ...draft, goods: draft.goods.filter((id) => id !== good.id) })
                  }
                  aria-label={t("removeNamed", { name: good.name })}
                  className={roundButtonClasses()}
                >
                  <X aria-hidden className="size-4" strokeWidth={3} />
                </button>
              </li>
            ))}
          </ul>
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
            if (event.key !== "Enter") return;
            event.preventDefault();
            if (matches[0]) addGood(matches[0]);
          }}
        />
        {searching && matches.length === 0 && (
          <p className="text-small text-muted">{t("noMatch")}</p>
        )}
        {searching && matches.length > 0 && (
          <>
            <ul className="grid gap-1.5 sm:grid-cols-2">{matches.slice(0, shown).map(goodRow)}</ul>
            {matches.length > shown && (
              <div>
                <Button variant="quiet" size="sm" onClick={() => setShown(shown + PICKER_PAGE)}>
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
                    onClick={() => addGood(good)}
                    aria-label={t("addNamed", { name: good.name })}
                    className={cn(chipClasses({ roomy: true }), "pl-1.5 disabled:opacity-55")}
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
      </fieldset>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <p id={`${uid}-missing`} role="status" className="text-small font-bold empty:hidden">
        {missing.length > 0 ? missingText(missing) : ""}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={busy || blocked} aria-describedby={`${uid}-missing`}>
          {busy ? fb("saving") : updating ? t("update") : t("post")}
        </Button>
        <Button variant="quiet" disabled={busy} onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
      <p className="text-fine text-muted">{t("remembered")}</p>
    </form>
  );
}

interface Loaded {
  server: GameServer;
  stamp: number;
  data: MarketBoardData | null;
}

export function MarketBoard({
  catalog,
  currency,
}: {
  catalog: MarketCatalog;
  currency: string | null;
}) {
  const t = useTranslations("marketBoard");
  const fb = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const locale = useLocale() as Locale;
  const uid = useId();
  const remembered = useServer();
  const format = useFormatter();
  const now = useMinuteClock();
  const money = useMoney(currency);
  const age = useAge(now);
  const saveErrorText = useSaveErrorText();
  const memory = useMarketMemory();
  const account = useAccount({ eager: true });
  const me = account.status === "signedIn" ? account.me.user : null;
  const userId = me?.id ?? null;
  const admin = me?.role === "admin";
  const settled = account.status !== "idle" && account.status !== "loading" && memory !== null;
  const token = memory?.token ?? "";

  const { value: address, change } = useAddressState<MarketAddress>(
    readMarketAddress,
    writeMarketAddress,
  );
  const server = address.server ?? remembered;
  const shareHash = useShareHash();
  const [stamp, setStamp] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [own, setOwn] = useState<{ key: string; listing: OwnMarketListing | null } | null>(null);
  const [friend, setFriend] = useState<{ userId: string; card: OwnFriendCard | null } | null>(null);
  const [openGood, setOpenGood] = useState<string | null>(null);
  const [notice, setNotice] = useState<FormNotice | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    editorApi
      .marketBoard(server, locale)
      .then((data) => {
        if (current) setLoaded({ server, stamp, data });
      })
      .catch(() => {
        if (current) setLoaded({ server, stamp, data: null });
      });
    return () => {
      current = false;
    };
  }, [server, locale, stamp]);

  const ownerKey = settled ? `${userId ?? ""}|${token}` : null;
  useEffect(() => {
    if (ownerKey === null) return;
    let current = true;
    editorApi
      .myMarketListing(token)
      .then((mine) => {
        if (current) setOwn({ key: ownerKey, listing: mine.listing });
      })
      .catch(() => {
        if (current) setOwn({ key: ownerKey, listing: null });
      });
    return () => {
      current = false;
    };
  }, [ownerKey, token]);

  useEffect(() => {
    if (!userId) return;
    let current = true;
    editorApi
      .myFriendCard()
      .then((mine) => {
        if (current) setFriend({ userId, card: mine.card });
      })
      .catch(() => {
        if (current) setFriend({ userId, card: null });
      });
    return () => {
      current = false;
    };
  }, [userId]);

  const reload = () => setStamp((value) => value + 1);
  const pickServer = (id: GameServer) => {
    setServer(id);
    change((current) => ({ ...current, server: null }));
  };
  const closeShare = () => {
    shareHash.clear();
    change((current) => ({ ...current, share: false }));
  };
  const mine = own && own.key === ownerKey ? own : null;
  const friendCard = friend && friend.userId === userId ? friend : null;
  const formReady = mine !== null && memory !== null && (!userId || friendCard !== null);
  const waiting = loaded?.server !== server || loaded.stamp !== stamp;
  const data = loaded && loaded.server === server ? loaded.data : null;
  const failed = loaded !== null && !waiting && loaded.data === null;
  const view = address.view;

  async function saveListing(listing: MarketListingFields): Promise<string | null> {
    if (!memory || ownerKey === null) return fb("errors.failed");
    try {
      const saved = await editorApi.saveMarketListing(listing, token);
      const kept = userId ? "" : (saved.token ?? token);
      saveMarketMemory({
        starCode: saved.listing.starCode,
        server: saved.listing.server,
        name: saved.listing.name,
        token: kept,
        recent: rememberGoods(
          memory.recent,
          listing.shop.map((item) => (typeof item === "string" ? item : item.id)),
        ),
      });
      setOwn({ key: `${userId ?? ""}|${kept}`, listing: saved.listing });
      setNotice({ tone: "done", text: t("share.saved") });
      closeShare();
      if (isServer(saved.listing.server)) pickServer(saved.listing.server);
      reload();
      return null;
    } catch (error) {
      return saveErrorText(error);
    }
  }

  async function removeOwn() {
    if (ownerKey === null) return;
    setBusy(true);
    try {
      await editorApi.deleteMarketListing(token);
      setOwn({ key: ownerKey, listing: null });
      setNotice({ tone: "done", text: t("share.deleted") });
      reload();
    } catch (error) {
      setNotice({ tone: "error", text: saveErrorText(error) });
    } finally {
      setBusy(false);
    }
  }

  async function removeListing(listingId: string) {
    try {
      await editorApi.removeMarketListing(listingId);
      setNotice(null);
    } catch {
      setNotice({ tone: "error", text: t("board.removeFailed") });
    }
    reload();
  }

  const tools: RowTools = {
    locale,
    money,
    age,
    ownId: mine?.listing?.id ?? null,
    admin,
    onRemove: removeListing,
  };

  const searchIndex = useMemo(
    () =>
      buildMarketSearch({ crops: data?.crops ?? [], goods: data?.shop ?? [], catalog, locale }),
    [data, catalog, locale],
  );
  const crops = (data?.crops ?? []).filter((entry) => !address.item || entry.id === address.item);
  const goods = (data?.shop ?? []).filter((entry) => !address.item || entry.id === address.item);
  const soughtName = address.item
    ? ((view === "crops" ? catalog.crops : catalog.goods).find((each) => each.id === address.item)
        ?.name ?? address.item)
    : "";
  const shownEntries = view === "crops" ? crops.length : goods.length;
  const totalEntries = view === "crops" ? (data?.crops.length ?? 0) : (data?.shop.length ?? 0);
  const sharing = address.share || shareHash.open;
  const cropNames = new Map(catalog.crops.map((crop) => [crop.id, crop.name]));
  const wantedNow = (now === null ? [] : wantedGroups(catalog.periods, server, now))
    .map((group) => group.flatMap((id) => cropNames.get(id) ?? []))
    .filter((group) => group.length > 0);
  const openShare = () => {
    setNotice(null);
    change((current) => ({ ...current, share: true }));
  };

  return (
    <div className="flex flex-col gap-5">
      <section
        id={SHARE_ANCHOR}
        aria-labelledby={`${uid}-share`}
        className="panel flex scroll-mt-24 flex-col gap-3"
      >
        <h2 id={`${uid}-share`}>{mine?.listing && !sharing ? t("own.title") : t("share.title")}</h2>
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
        {!sharing && !mine?.listing && (
          <div className="flex flex-col items-start gap-2.5">
            <p className="max-w-[60ch] text-small">{t("share.lead")}</p>
            <Button onClick={openShare}>{t("share.open")}</Button>
          </div>
        )}
        {!sharing && mine?.listing && (
          <div className="flex flex-col items-start gap-2.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <CopyCode code={mine.listing.starCode} />
              {isServer(mine.listing.server) && <Tag>{serverName(mine.listing.server)}</Tag>}
              <span className="text-fine text-muted">{age(mine.listing.savedAt)}</span>
            </div>
            <p className="text-small tabular-nums">
              {t("own.summary", {
                crops: mine.listing.crops.length,
                goods: mine.listing.shop.length,
              })}
            </p>
            {mine.listing.cropsExpired && <Notice>{t("own.cropsExpired")}</Notice>}
            {mine.listing.shopExpired && <Notice>{t("own.shopExpired")}</Notice>}
            <div className="flex flex-wrap items-center gap-2">
              <Button disabled={busy} onClick={openShare}>
                {t("share.update")}
              </Button>
              <ConfirmButton
                label={t("own.remove")}
                confirmLabel={fb("removeYes")}
                cancelLabel={fb("keep")}
                disabled={busy}
                onConfirm={removeOwn}
              />
            </div>
          </div>
        )}
        {sharing && !formReady && (
          <p role="status" className="text-small text-muted">
            {fb("checking")}
          </p>
        )}
        {sharing && formReady && memory && (
          <ShareForm
            key={mine.listing?.id ?? "new"}
            catalog={catalog}
            initial={draftOf(mine.listing, memory, friendCard?.card ?? null, server)}
            updating={mine.listing !== null}
            recent={memory.recent}
            now={now}
            onSubmit={saveListing}
            onCancel={closeShare}
          />
        )}
      </section>

      <section aria-labelledby={`${uid}-board`} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-x-2.5">
          <h2 id={`${uid}-board`}>{t("board.title")}</h2>
          {data && (
            <span className="text-fine font-bold text-muted tabular-nums">
              {t("board.planets", { count: data.planets })}
            </span>
          )}
        </div>
        <MarketSearch
          index={searchIndex}
          initialQuery={address.query}
          money={money}
          onType={() => {
            if (address.query) change((current) => ({ ...current, query: "" }));
          }}
          onChoose={(hit) => {
            setOpenGood(null);
            change((current) => ({ ...current, view: hit.view, item: hit.id, query: "" }));
          }}
          footer={(_query, hits) =>
            hits.some((hit) => !hit.posted) && !sharing ? (
              <p className="border-t-2 border-line px-1.5 pt-2 pb-1 text-fine">
                <a href={`#${SHARE_ANCHOR}`} onClick={openShare} className="link font-extrabold">
                  {t("share.open")}
                </a>
              </p>
            ) : null
          }
        />
        <p className="max-w-[68ch] text-fine text-muted">{t("visitHint")}</p>

        <div role="group" aria-label={fb("server")} className="flex flex-wrap gap-1.5">
          {SERVERS.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={server === id}
              onClick={() => pickServer(id)}
              className={chipClasses({ pressed: server === id, roomy: true })}
            >
              {serverName(id)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label={t("viewLegend")} className="flex flex-wrap gap-1.5">
            {MARKET_VIEWS.map((id: MarketView) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                onClick={() => change((current) => ({ ...current, view: id, item: null }))}
                className={chipClasses({ pressed: view === id, roomy: true })}
              >
                {t(`views.${id}`)}
              </button>
            ))}
          </div>
          <Button variant="quiet" size="sm" onClick={reload}>
            <RefreshCw aria-hidden className="size-4" strokeWidth={2.6} />
            {t("board.refresh")}
          </Button>
        </div>

        <Countdown
          server={server}
          hours={view === "crops" ? PRICE_CHANGE_LOCAL_HOURS : RESET_LOCAL_HOURS}
          now={now}
          messageKey={view === "crops" ? "pricesChangeIn" : "restocksIn"}
        />
        {view === "crops" && wantedNow.length > 0 && (
          <p className="max-w-[68ch] text-small">
            {t("board.wants", { crops: format.list(wantedNow[0], { type: "conjunction" }) })}
            {wantedNow.slice(1).map((group) => (
              <span key={group.join()}>
                {" "}
                {t("board.wantsOther", { crops: format.list(group, { type: "conjunction" }) })}
              </span>
            ))}
          </p>
        )}

        {address.item && (
          <div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => change((current) => ({ ...current, item: null }))}
            >
              <X aria-hidden className="size-4" strokeWidth={2.6} />
              {t("board.showEverything")}
            </Button>
          </div>
        )}

        {!loaded && (
          <p role="status" className="text-small text-muted">
            {t("board.loading")}
          </p>
        )}
        {failed && (
          <div className="flex flex-col items-start gap-2">
            <p role="alert" className="text-small">
              {t("board.unreachable")}
            </p>
            <Button variant="secondary" size="sm" onClick={reload}>
              {fb("retry")}
            </Button>
          </div>
        )}
        {data && shownEntries === 0 && (
          <div className="flex flex-col items-start gap-2.5">
            <p className="max-w-[60ch] text-small text-muted">
              {address.item
                ? t("board.notPosted", { name: soughtName })
                : view === "crops"
                  ? t("board.emptyCrops")
                  : t("board.emptyGoods")}
            </p>
            {(totalEntries === 0 || address.item) && !sharing && (
              <a href={`#${SHARE_ANCHOR}`} onClick={openShare} className="link text-small font-extrabold">
                {t("share.open")}
              </a>
            )}
          </div>
        )}
        {data && view === "crops" && crops.length > 0 && (
          <ul
            aria-busy={waiting}
            className={cn(
              "grid gap-2.5 transition-opacity duration-150 sm:grid-cols-2",
              waiting && "opacity-60",
            )}
          >
            {crops.map((entry) => (
              <CropCard key={entry.id} entry={entry} tools={tools} />
            ))}
          </ul>
        )}
        {data && view === "goods" && goods.length > 0 && (
          <ul
            aria-busy={waiting}
            className={cn(
              "grid gap-2 transition-opacity duration-150 sm:grid-cols-2",
              waiting && "opacity-60",
            )}
          >
            {goods.map((entry) => {
              const open = openGood === entry.id || address.item === entry.id;
              return (
                <GoodCard
                  key={entry.id}
                  entry={entry}
                  open={open}
                  onToggle={() => setOpenGood(open ? null : entry.id)}
                  tools={tools}
                />
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
