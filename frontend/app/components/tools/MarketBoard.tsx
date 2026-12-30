"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { ChevronRight, IdCard, RefreshCw, Repeat2, Sprout, Store } from "lucide-react";
import { useAccount } from "@/app/components/account/account-store";
import { Notice } from "@/app/components/contribute/shared";
import { setServer, useServer } from "@/app/components/server/server-store";
import { useAddressState } from "@/app/components/tools/calculator-parts";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { PassportLink } from "@/app/components/passport/PassportLink";
import { MarketShareCard } from "@/app/components/tools/MarketShareCard";
import { MarketItemSheet } from "@/app/components/tools/MarketItemSheet";
import { MarketListSheet } from "@/app/components/tools/MarketListSheet";
import { OwnListingLine, ScanLine } from "@/app/components/tools/OwnListingLine";
import { marketAfterLoad, usePlanetScan, type HeldMarket, type OwnMarket } from "@/app/components/tools/use-planet-scan";
import { MarketTrading, TradeSearch } from "@/app/components/tools/MarketTrading";
import {
  GridSkeleton,
  PriceFrom,
  RangeMeter,
  RowSkeleton,
  type PlanetOffer,
} from "@/app/components/tools/MarketParts";
import { MarketSearch } from "@/app/components/tools/MarketSearch";
import { ScanCredit } from "@/app/components/tools/ScanCredit";
import { useBoardRefresh, type HeldBoard } from "@/app/components/tools/use-board-refresh";
import { clockTime, useTimedWords } from "@/app/components/tools/scan-words";
import { useMarketOffers } from "@/app/components/tools/use-market-offers";
import {
  readMarketMemory,
  rememberMarketToken,
  saveMarketMemory,
  useMarketMemory,
  useMinuteClock,
} from "@/app/components/tools/market-store";
import {
  Badge,
  Button,
  EmptyState,
  IconTile,
  LeafHeading,
  ScrollFade,
  Segmented,
  Select,
  Status,
  Tag,
  chipClasses,
} from "@/app/components/ui";
import { usePlayer } from "@/app/components/account/player-store";
import type { Locale } from "@/i18n/locales";
import type { PlayerProfile } from "@/lib/player-profile";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { FRIEND_NAME_MAX } from "@/lib/friend-card";
import { SERVERS, isServer, type GameServer } from "@/lib/daily-reset";
import { knownTradeCode } from "@/lib/trade";
import {
  ApiError,
  editorApi,
  type MarketBoardData,
  type MarketCropEntry,
  type MarketShopEntry,
  type OwnFriendCard,
  type OwnMarketListing,
} from "@/lib/editor-api";
import { passportStamp } from "@/lib/passport-stamp";
import { marketCardPath } from "@/lib/share-card/market";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { currentBoard, listFillingUp, quietReadsAfter } from "@/lib/market-live";
import {
  MARKET_VIEWS,
  PRICE_CHANGE_LOCAL_HOURS,
  RESET_LOCAL_HOURS,
  SHARE_ANCHOR,
  SHARE_ANCHORS,
  buildMarketSearch,
  cropArt,
  goodKinds,
  goodSorts,
  headlinePrice,
  keptDeviceToken,
  nextBoardChange,
  nextTurn,
  readMarketAddress,
  rememberGoods,
  sortGoods,
  timeLeft,
  wantedGroups,
  writeMarketAddress,
  type GoodSort,
  type MarketAddress,
  type MarketCatalog,
  type MarketDraft,
  type MarketListingFields,
  type MarketItemView,
  type MarketMemory,
} from "@/lib/market-board";
import type { EntityKind } from "@/types/game-data";

const HASH_EVENT = "hashchange";
const GRID_PAGE = 24;
const EVERY_SHOP_ITEM = 2_000;
const VIEW_ICONS = { crops: Sprout, goods: Store, trading: Repeat2 } as const;
const KIND_LABELS: Partial<Record<EntityKind, "furniture" | "clothing">> = {
  furniture: "furniture",
  clothing: "clothing",
};

interface FormNotice {
  tone: "done" | "error";
  text: string;
}

interface Loaded {
  server: GameServer;
  stamp: number;
  data: MarketBoardData | null;
  skew: number;
  failed: boolean;
  quietReads: number;
  cropsOnly?: boolean;
}

function afterFailure(held: Loaded | null, server: GameServer, stamp: number): Loaded {
  const kept = held?.server === server ? held : { server, data: null, skew: 0, quietReads: 0 };
  return { ...kept, stamp, failed: true };
}

function afterRead(held: Loaded | null, server: GameServer, stamp: number, data: MarketBoardData, skew: number): Loaded {
  const before =
    held?.server === server && held.data && !held.cropsOnly
      ? { data: held.data, quietReads: held.quietReads }
      : null;
  return {
    server,
    stamp,
    data,
    skew,
    failed: false,
    quietReads: quietReadsAfter(before, data),
  };
}

function artOf(item: { id: string; kind: EntityKind; icon?: string }) {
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
  return {
    open: SHARE_ANCHORS.includes(hash),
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
  const format = useSiteFormatter();
  const coin = currency ?? t("dough");
  return (amount) => t("amount", { amount: format.number(amount), currency: coin });
}

function isSameVisitor(key: string, userId: string | null): boolean {
  return key.split("|")[0] === (userId ?? "");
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

function draftOf(
  own: OwnMarketListing | null,
  memory: MarketMemory,
  friend: OwnFriendCard | null,
  player: PlayerProfile,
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
    starCode: memory.starCode || player.starCode || friend?.starCode || "",
    server: memory.server || player.server || friend?.server || server,
    name: memory.name || friend?.name || player.name.slice(0, FRIEND_NAME_MAX),
    prices: {},
    goods: [],
    goodPrices: {},
  };
}

function useGrowingCount(total: number, key: string): [number, (node: HTMLElement | null) => void] {
  const [grown, setGrown] = useState({ key, count: GRID_PAGE });
  const count = grown.key === key ? grown.count : GRID_PAGE;
  const watcher = useRef<IntersectionObserver | null>(null);
  const attach = (node: HTMLElement | null) => {
    watcher.current?.disconnect();
    if (!node || typeof IntersectionObserver === "undefined") return;
    watcher.current = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setGrown({ key, count: Math.min(total, count + GRID_PAGE) });
        }
      },
      { rootMargin: "600px" },
    );
    watcher.current.observe(node);
  };
  return [Math.min(count, total), attach];
}

function GoodsGrid({
  goods,
  sorts,
  sort: chosen,
  onSort,
  locale,
  money,
  onOpen,
}: {
  goods: readonly MarketShopEntry[];
  sorts: readonly GoodSort[];
  sort: GoodSort;
  onSort: (sort: GoodSort) => void;
  locale: Locale;
  money: (amount: number) => string;
  onOpen: (id: string) => void;
}) {
  const t = useTranslations("marketBoard");
  const nav = useTranslations("nav");
  const sort = sorts.includes(chosen) ? chosen : sorts[0];
  const [kind, setKind] = useState<EntityKind | null>(null);
  const kinds = useMemo(() => goodKinds(goods), [goods]);
  const active = kind && kinds.includes(kind) ? kind : null;
  const listed = useMemo(
    () =>
      sortGoods(
        goods.filter((good) => active === null || good.kind === active),
        sort,
      ),
    [goods, active, sort],
  );
  const [shown, sentinel] = useGrowingCount(listed.length, `${active ?? "all"}:${sort}`);
  const kindLabel = (each: EntityKind) => {
    const key = KIND_LABELS[each];
    return key ? nav(key) : each;
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <ScrollFade className="-mx-1 min-w-0 overflow-x-auto px-1 py-1 [scrollbar-width:none] sm:flex-1">
          <div role="group" aria-label={t("filters.label")} className="flex w-max gap-1.5">
          {[null, ...kinds].map((each) => (
            <button
              key={each ?? "all"}
              type="button"
              aria-pressed={active === each}
              onClick={() => setKind(each)}
              className={cn(chipClasses({ pressed: active === each, roomy: true }), "min-h-11 flex-none")}
            >
              {each === null ? t("filters.all") : kindLabel(each)}
            </button>
          ))}
          </div>
        </ScrollFade>
        <Select
          value={sort}
          onChange={(event) => onSort(event.target.value as GoodSort)}
          aria-label={t("sort.label")}
          className="self-start sm:flex-none sm:self-auto"
        >
          {sorts.map((each) => (
            <option key={each} value={each}>
              {t(`sort.${each}`)}
            </option>
          ))}
        </Select>
      </div>
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {listed.slice(0, shown).map((good) => {
          const name = localize(good.name, locale);
          return (
            <li key={good.id} className="min-w-0">
              <button
                type="button"
                onClick={() => onOpen(good.id)}
                title={name}
                className="tile tile-lift flex h-full w-full cursor-pointer flex-col gap-1.5 p-2 text-left"
              >
                <IconTile entity={artOf(good)} size="fill" />
                <span className="line-clamp-2 min-h-[2.3em] font-display text-small leading-[1.15] font-extrabold break-words">
                  {name}
                </span>
                <PriceFrom best={good.best} usual={good.price} money={money} className="text-fine" />
                <Badge className="mt-auto self-start">{t("board.planets", { count: good.planets })}</Badge>
              </button>
            </li>
          );
        })}
      </ul>
      {shown < listed.length && <div ref={sentinel} aria-hidden className="h-px" />}
    </div>
  );
}

function CropsView({
  crops,
  wanted,
  catalog,
  locale,
  money,
  onOpen,
}: {
  crops: readonly MarketCropEntry[];
  wanted: readonly string[];
  catalog: MarketCatalog;
  locale: Locale;
  money: (amount: number) => string;
  onOpen: (id: string) => void;
}) {
  const t = useTranslations("marketBoard");
  const posted = new Map(crops.map((crop) => [crop.id, crop]));
  const wantedCrops = wanted.flatMap((id) => catalog.crops.find((crop) => crop.id === id) ?? []);
  const others = crops.filter((crop) => !wanted.includes(crop.id));

  return (
    <div className="flex flex-col gap-4">
      {wantedCrops.length > 0 && (
        <ul className="grid gap-2.5 lg:grid-cols-3">
          {wantedCrops.map((crop) => {
            const entry = posted.get(crop.id);
            const price = entry ? headlinePrice(entry) : null;
            const best = entry?.best ?? null;
            const body = (
              <>
                <span className="flex items-center gap-3">
                  <IconTile entity={cropArt(entry ?? crop)} size="md" />
                  <span className="min-w-0 flex-1 font-display text-lead leading-tight font-extrabold break-words">
                    {crop.name}
                  </span>
                  <span className="flex-none font-display text-headline leading-none font-extrabold tabular-nums">
                    {price === null ? "" : money(price)}
                  </span>
                </span>
                {best !== null && <RangeMeter price={best} min={crop.min} max={crop.max} />}
                <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-fine text-muted tabular-nums">
                  <span>
                    {(!entry || best !== null) && t("board.range", { min: crop.min, max: crop.max })}
                    {best !== null && <span aria-hidden> · </span>}
                    {entry && t("board.planets", { count: entry.planets })}
                  </span>
                  {!entry ? (
                    <span className="font-bold">{t("crops.noPrice")}</span>
                  ) : best === null ? null : best >= crop.max ? (
                    <Tag className="bg-tag-positive text-tag-positive-ink">{t("board.topPrice")}</Tag>
                  ) : (
                    <span>{t("board.best")}</span>
                  )}
                </span>
              </>
            );
            return (
              <li key={crop.id} className="min-w-0">
                {entry ? (
                  <button
                    type="button"
                    onClick={() => onOpen(crop.id)}
                    className="tile tile-lift flex h-full w-full cursor-pointer flex-col justify-center gap-2 p-3 text-left"
                  >
                    {body}
                  </button>
                ) : (
                  <div className="tile flex h-full w-full flex-col justify-center gap-2 p-3 text-left">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {others.length > 0 && (
        <section className="flex flex-col gap-2">
          {wantedCrops.length > 0 && <LeafHeading as="h3" title={t("crops.others")} className="mb-0" />}
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((entry) => {
              const price = headlinePrice(entry);
              return (
              <li key={entry.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => onOpen(entry.id)}
                  className="flex min-h-14 w-full cursor-pointer items-center gap-2.5 rounded-ctl border border-line-strong bg-paper px-2.5 py-1.5 text-left transition-colors duration-150 hover:border-line-strong"
                >
                  <IconTile entity={cropArt(entry)} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block leading-tight font-extrabold break-words">
                      {localize(entry.name, locale)}
                    </span>
                    {entry.best !== null && (
                      <span className="block text-fine text-muted tabular-nums">
                        {t("board.range", { min: entry.min, max: entry.max })}
                      </span>
                    )}
                  </span>
                  <span className="flex-none font-display text-lead font-extrabold tabular-nums">
                    {price === null ? "" : money(price)}
                  </span>
                  <ChevronRight aria-hidden className="size-4 flex-none text-muted" strokeWidth={3} />
                </button>
              </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

export function MarketBoard({
  catalog,
  firstCrops,
  currency,
  title,
  share: shareAction,
}: {
  catalog: MarketCatalog;
  firstCrops: MarketBoardData | null;
  currency: string | null;
  title: ReactNode;
  share: ReactNode;
}) {
  const t = useTranslations("marketBoard");
  const fb = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const serverShort = useTranslations("server.short");
  const locale = useLocale() as Locale;
  const format = useSiteFormatter();
  const { formatFor } = useTimedWords();
  const uid = useId();
  const remembered = useServer();
  const now = useMinuteClock();
  const money = useMoney(currency);
  const saveErrorText = useSaveErrorText();
  const memory = useMarketMemory();
  const player = usePlayer();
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
  const [reloads, setReloads] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(
    firstCrops && isServer(firstCrops.server)
      ? {
          server: firstCrops.server,
          stamp: 0,
          data: firstCrops,
          skew: 0,
          failed: false,
          quietReads: 0,
          cropsOnly: true,
        }
      : null,
  );
  const [own, setOwn] = useState<HeldMarket | null>(null);
  const [friend, setFriend] = useState<{ userId: string; card: OwnFriendCard | null } | null>(null);
  const [notice, setNotice] = useState<FormNotice | null>(null);
  const [busy, setBusy] = useState(false);
  const [sort, setSort] = useState<GoodSort>("listed");
  const [openReports, setOpenReports] = useState<number | null>(null);
  const router = useRouter();
  const mayOverwrite = useRef(false);
  const scanAnswers = useRef(0);

  useEffect(() => {
    if (!admin) return;
    if (window.location.hash === "#reports") {
      router.replace("/account#market");
      return;
    }
    let current = true;
    Promise.all([editorApi.marketReports(), editorApi.tradeReports()])
      .then(([planets, trades]) => {
        if (current) setOpenReports(planets.listings.length + trades.listings.length);
      })
      .catch(() => {
        if (current) setOpenReports(null);
      });
    return () => {
      current = false;
    };
  }, [admin, stamp, router]);

  useEffect(() => {
    if (address.view === "trading") return;
    let current = true;
    editorApi
      .marketBoard(server, locale, EVERY_SHOP_ITEM)
      .then((data) => {
        const skew = Date.parse(data.now) - Date.now();
        if (current) setLoaded((held) => afterRead(held, server, stamp, data, skew));
      })
      .catch(() => {
        if (current) setLoaded((held) => afterFailure(held, server, stamp));
      });
    return () => {
      current = false;
    };
  }, [server, locale, stamp, address.view]);

  const ownerKey = settled ? `${userId ?? ""}|${token}` : null;
  useEffect(() => {
    if (ownerKey === null) return;
    let current = true;
    const answersBefore = scanAnswers.current;
    const settle = (loaded: OwnMarket | null) => {
      if (!current) return;
      const answered = scanAnswers.current !== answersBefore;
      setOwn((held) =>
        marketAfterLoad(held, loaded, {
          key: ownerKey,
          sameVisitor: held !== null && isSameVisitor(held.key, userId),
          answered,
        }),
      );
    };
    editorApi.myMarketListing(token).then(settle, () => settle(null));
    return () => {
      current = false;
    };
  }, [ownerKey, token, userId]);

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

  const readAgain = () => setStamp((value) => value + 1);
  const reload = () => {
    setReloads((value) => value + 1);
    readAgain();
  };
  const pickServer = (id: GameServer) => {
    setServer(id);
    change((current) => ({ ...current, server: null }));
  };
  const openList = () => {
    setNotice(null);
    if (scan?.state === "done") scanning.putAway();
    change((current) => ({ ...current, share: true, item: null }));
  };
  const closeList = () => {
    mayOverwrite.current = false;
    shareHash.clear();
    scanning.putAway();
    change((current) => ({ ...current, share: false }));
  };
  const openItem = (view: MarketItemView, id: string) =>
    change((current) => ({ ...current, view, item: id, query: "" }));
  const closeItem = () => change((current) => ({ ...current, item: null }));

  const mine = own && settled && isSameVisitor(own.key, userId) ? own : null;
  const friendCard = friend && friend.userId === userId ? friend : null;
  const formReady = mine !== null && memory !== null && (!userId || friendCard !== null);
  const waiting = loaded?.server !== server || loaded.stamp !== stamp;
  const view = address.view;
  const usable = loaded?.server === server && !(loaded.cropsOnly && view === "goods");
  const heldData = usable ? loaded.data : null;
  const failed = !waiting && loaded.failed && heldData === null;
  const held = useMemo<HeldBoard | null>(
    () =>
      loaded?.server === server && loaded.data && (loaded.failed || !loaded.cropsOnly)
        ? { data: loaded.data, skew: loaded.skew, failed: loaded.failed, quietReads: loaded.quietReads }
        : null,
    [loaded, server],
  );
  const endedAt = useBoardRefresh(view === "trading" ? null : held, readAgain);
  const boardNow = now === null ? null : Math.max(now, endedAt) + (loaded?.skew ?? 0);
  const data = useMemo(
    () => heldData && (boardNow === null ? heldData : currentBoard(heldData, boardNow)),
    [heldData, boardNow],
  );
  const trading = view === "trading";
  const listing = address.share || shareHash.open;
  const tradeCode = memory
    ? ([memory.starCode, player.starCode, friendCard?.card?.starCode ?? ""]
        .map((code) => knownTradeCode(code, server))
        .find((code) => code !== "") ?? "")
    : "";
  const rememberTradeCode = (code: string) => {
    if (memory) saveMarketMemory({ ...memory, starCode: code, server });
  };
  const rememberPlanet = (planet: { starCode: string; name: string; server: string }) => {
    const held = readMarketMemory();
    saveMarketMemory({ ...held, ...planet });
  };
  const scanning = usePlanetScan({
    state: mine?.planetScan ?? null,
    token,
    signedOut: !userId,
    change: (update) => {
      scanAnswers.current += 1;
      setOwn((held) => held && { ...held, ...update(held) });
    },
    onToken: (issued) => {
      setOwn((held) => held && { ...held, key: `${userId ?? ""}|${issued}` });
      rememberMarketToken(issued);
    },
    onDone: (listing) => {
      const { starCode, name } = listing;
      rememberPlanet({ starCode, name, server: listing.server });
      if (listing.server !== server) change((current) => ({ ...current, server: listing.server }));
      readAgain();
    },
  });
  const scan = scanning.state?.scan ?? null;
  const showScan = () => {
    setNotice(null);
    change((current) => ({
      ...current,
      view: current.view === "trading" ? "crops" : current.view,
      share: true,
      item: null,
    }));
  };
  const scanAgain = (listing: OwnMarketListing) => {
    showScan();
    void scanning.start(listing.starCode, listing.name, false);
  };
  const searchTrades = (query: string) =>
    change((current) => (current.query === query ? current : { ...current, query }));

  async function saveListing(fields: MarketListingFields): Promise<string | null> {
    if (!memory || ownerKey === null) return fb("errors.failed");
    try {
      const saved = await editorApi.saveMarketListing(fields, token, mayOverwrite.current);
      mayOverwrite.current = false;
      const kept = keptDeviceToken(token, saved.token);
      saveMarketMemory({
        starCode: saved.listing.starCode,
        server: saved.listing.server,
        name: saved.listing.name,
        token: kept,
        recent: rememberGoods(
          memory.recent,
          fields.shop.map((item) => (typeof item === "string" ? item : item.id)),
        ),
      });
      setOwn((held) => ({
        key: `${userId ?? ""}|${kept}`,
        listing: saved.listing,
        planetScan: held?.planetScan ?? null,
      }));
      setNotice({ tone: "done", text: t("share.saved") });
      closeList();
      if (isServer(saved.listing.server)) pickServer(saved.listing.server);
      reload();
      return null;
    } catch (error) {
      if (error instanceof ApiError && error.reason === "overwrite") {
        mayOverwrite.current = true;
        return t("planetScan.overwriteSave", { code: error.starCode ?? "" });
      }
      return saveErrorText(error);
    }
  }

  async function removeOwn(): Promise<string | null> {
    if (ownerKey === null) return fb("errors.failed");
    setBusy(true);
    try {
      await editorApi.deleteMarketListing(token);
      setOwn((held) => ({
        key: ownerKey,
        listing: null,
        planetScan: held?.planetScan ? { ...held.planetScan, scan: null, keep: null } : null,
      }));
      setNotice({ tone: "done", text: t("share.deleted") });
      closeList();
      reload();
      return null;
    } catch (error) {
      return saveErrorText(error);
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

  const searchIndex = useMemo(
    () =>
      buildMarketSearch({ crops: data?.crops ?? [], goods: data?.shop ?? [], catalog, locale }),
    [data, catalog, locale],
  );
  const wanted = useMemo(
    () => [
      ...new Set(
        (now === null ? (data?.wanted ?? []) : wantedGroups(catalog.periods, server, now)).flat(),
      ),
    ],
    [catalog.periods, data, server, now],
  );
  const wantedNames = wanted.flatMap(
    (id) => catalog.crops.find((crop) => crop.id === id)?.name ?? [],
  );
  const turn =
    now === null
      ? null
      : timeLeft(
          nextBoardChange(
            nextTurn(server, view === "crops" ? PRICE_CHANGE_LOCAL_HOURS : RESET_LOCAL_HOURS, now),
            view === "crops" ? data?.partner?.cropsUntil : data?.partner?.shopUntil,
            now,
          ),
          now,
        );
  const empty = data !== null && (view === "crops" ? data.crops.length : data.shop.length) === 0;
  const elsewhere = data === null ? 0 : view === "crops" ? Math.max(data.planets, data.shopPlanets) : data.planets;
  const outOfDate = empty && loaded?.failed === true;
  const counted = outOfDate ? null : data;
  const status = [
    view === "goods" && counted ? t("board.items", { count: counted.shopItems }) : null,
    counted ? t("board.planets", { count: view === "goods" ? counted.shopPlanets : counted.planets }) : null,
    turn ? t(view === "crops" ? "board.pricesChangeIn" : "board.restocksIn", turn) : null,
  ].filter((part): part is string => part !== null);

  const openCrop = view === "crops" ? data?.crops.find((crop) => crop.id === address.item) : undefined;
  const openPrice = openCrop ? headlinePrice(openCrop) : null;
  const openGood = view === "goods" ? data?.shop.find((good) => good.id === address.item) : undefined;
  const openOffers = useMarketOffers(
    server,
    trading ? null : (openCrop?.id ?? openGood?.id ?? null),
    reloads,
    (view === "crops" ? heldData?.cropsUntil : heldData?.shopUntil) ?? "",
    openCrop ?? openGood,
    boardNow,
  );
  const nothingOffered = { offers: [], planets: 0, state: "ready", retrying: false, more: null, retry: reload } as const;
  const sought =
    address.item && data && !trading && !openCrop && !openGood
      ? (view === "crops" ? catalog.crops : catalog.goods).find((each) => each.id === address.item)
      : undefined;
  const openEntry = openCrop ?? openGood;
  const openName = openEntry ? localize(openEntry.name, locale) : (sought?.name ?? "");
  const nobodyLeft = openOffers.planets === 0 && openOffers.state === "ready";
  const sheetTools = {
    now,
    ownId: mine?.listing?.id ?? null,
    ownCode: mine?.listing?.starCode ?? null,
    admin,
    onRemove: removeListing,
    onClose: closeItem,
  };
  const offerPrice = (offer: PlanetOffer) =>
    offer.price === null ? null : <b className="text-ink tabular-nums">{money(offer.price)}</b>;
  const filling = trading ? null : listFillingUp(data?.partner, view, boardNow);
  const timed = (word: "filling.crops" | "filling.goods" | "filling.noCrop" | "filling.noGood", since: string) =>
    t(word, { time: clockTime(formatFor(word), since), name: openName });
  const nobodyYet =
    filling === null || (view === "crops" && !wanted.includes(address.item ?? ""))
      ? t("board.notPosted", { name: openName })
      : filling.since === null
        ? t("filling.noneUntimed", { name: openName })
        : timed(view === "crops" ? "filling.noCrop" : "filling.noGood", filling.since);
  const emptyText = outOfDate
    ? t(view === "crops" ? "board.refreshFailedCrops" : "board.refreshFailedGoods")
    : elsewhere > 0
      ? t(view === "crops" ? "board.onlyGoods" : "board.onlyCrops", {
          count: elsewhere,
          place: t(view === "crops" ? "views.goods" : "views.crops"),
        })
      : t(view === "crops" ? "board.emptyCrops" : "board.emptyGoods");
  const listCta = (
    <div className="flex flex-col items-start gap-2.5 py-2">
      <p className="text-small text-muted">{nobodyYet}</p>
      {!mine?.listing && <Button onClick={openList}>{t("share.open")}</Button>}
    </div>
  );

  const share =
    !userId && mine?.listing && !mine.listing.hidden ? (
      <details className="group/share mt-3 border-t-2 border-line pt-1">
        <summary className="link flex min-h-11 cursor-pointer list-none items-center gap-1 text-small font-bold [&::-webkit-details-marker]:hidden">
          {t("own.share")}
          <ChevronRight
            aria-hidden
            className="size-3.5 transition-transform duration-150 group-open/share:rotate-90"
            strokeWidth={3}
          />
        </summary>
        <div className="pt-2">
          <MarketShareCard
            heading={false}
            name={mine.listing.id}
            cardPath={(format) => marketCardPath(mine.listing!.id, format)}
            stamp={passportStamp([mine.listing.savedAt])}
            kind={mine.listing.kind}
            photo={mine.listing.photo}
            onPhotoChange={() => undefined}
            uid={null}
          />
        </div>
      </details>
    ) : null;

  return (
    <>
      <div id={SHARE_ANCHOR} className="scroll-mt-24">
      <PageBand
        compact
        title={title}
        lead={trading ? t("trading.lead") : t("short")}
        actions={
          <>
            {shareAction}
            <PassportLink
              label={t("share.makePassport")}
              size="compact"
              icon={<IdCard aria-hidden className="size-5 sm:hidden" />}
              className="max-sm:w-11 max-sm:px-0 sm:min-h-12 sm:px-[22px]"
            />
            <Button onClick={openList} size="compact" className="flex-none max-sm:order-first sm:min-h-12 sm:px-[22px]">
              {trading ? t("trading.open") : mine?.listing ? t("share.update") : t("share.open")}
            </Button>
          </>
        }
      >
        {!trading && (
        <details className="group/about min-w-0 text-small sm:mt-2">
          <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-2 [&::-webkit-details-marker]:hidden">
            <span className="link inline-flex min-h-11 items-center gap-0.5 text-fine">
              {t("about")}
              <ChevronRight
                aria-hidden
                className="size-3.5 transition-transform duration-150 group-open/about:rotate-90"
                strokeWidth={3}
              />
            </span>
          </summary>
          <p className="mt-1 max-w-measure text-fine text-muted">{t("lead")}</p>
          <p className="mt-1 max-w-measure text-fine text-muted">{t("visitHint")}</p>
        </details>
        )}
      </PageBand>
      </div>
      <PageBody tight>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      {scan && scan.state !== "done" && !(listing && !trading) ? (
        <ScanLine scan={scan} onShow={showScan} />
      ) : (
        mine && (
          <OwnListingLine
            listing={mine.listing}
            keep={scanning.state?.keep ?? null}
            now={now}
            onScanAgain={scanning.state?.available ? scanAgain : null}
          />
        )
      )}

      <div className="sticky top-[calc(var(--spacing-header)-0.375rem)] z-bar grid gap-1.5 border-b border-line-strong bg-ground py-2 md:grid-cols-2 lg:grid-cols-[auto_auto_minmax(0,1fr)] lg:items-center">
        <Segmented
          legend={t("viewLegend")}
          name={`${uid}-view`}
          value={view}
          onChange={(next) =>
            change((current) => ({
              ...current,
              view: next,
              item: null,
              share: false,
              query: next === "trading" || current.view === "trading" ? "" : current.query,
            }))
          }
          options={MARKET_VIEWS.map((id) => {
            const Icon = VIEW_ICONS[id];
            return {
              value: id,
              label: (
                <span className="inline-flex items-center justify-center gap-1.5">
                  <Icon aria-hidden className="size-4 flex-none max-sm:hidden" strokeWidth={2.6} />
                  {t(`views.${id}`)}
                </span>
              ),
            };
          })}
        />
        <Segmented
          legend={fb("server")}
          name={`${uid}-server`}
          value={server}
          onChange={pickServer}
          options={SERVERS.map((id) => ({
            value: id,
            label: serverShort(id),
            name: serverName(id),
          }))}
        />
        <div className="min-w-0 md:col-span-2 lg:col-span-1">
          {trading ? (
            <TradeSearch initial={address.query} onChange={searchTrades} />
          ) : (
            <MarketSearch
              compact
              index={searchIndex}
              initialQuery={address.query}
              money={money}
              onType={() => {
                if (address.query) change((current) => ({ ...current, query: "" }));
              }}
              onChoose={(hit) => openItem(hit.view, hit.id)}
            />
          )}
        </div>
      </div>

      {!trading && (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p role="status" className="text-fine font-bold text-muted tabular-nums">
              {status.join(" · ")}
            </p>
            {view === "crops" && wantedNames.length > 0 && (
              <p className="text-fine">
                {t("board.wants", { crops: format.list(wantedNames, { type: "conjunction" }) })}
              </p>
            )}
            {filling && !outOfDate && (
              <p className="text-fine">
                {filling.since === null
                  ? t("filling.untimed")
                  : timed(view === "crops" ? "filling.crops" : "filling.goods", filling.since)}
              </p>
            )}
            {!waiting && loaded.failed && data && !outOfDate && (
              <p role="status" className="text-fine font-bold">
                {t("board.refreshFailed")}
              </p>
            )}
            {data?.partner && !outOfDate && (
              <ScanCredit
                checkedAt={view === "crops" ? data.partner.cropsCheckedAt : data.partner.shopCheckedAt}
                now={now}
              />
            )}
          </div>
          <button
            type="button"
            onClick={reload}
            aria-label={t("board.refresh")}
            title={t("board.refresh")}
            className="inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-ctl border border-line-strong bg-chip text-ink transition-colors duration-150 hover:border-line-strong"
          >
            <RefreshCw aria-hidden className={cn("size-4", waiting && "animate-spin")} strokeWidth={2.6} />
          </button>
        </div>
      )}

      {!trading && (
        <p className="text-fine text-muted">
          {t.rich("mobaiAlert", {
            command: (chunks) => <code className="font-mono text-ink">{chunks}</code>,
            link: (chunks) => (
              <Link href="/tools/discord-bot" className="link tap">
                {chunks}
              </Link>
            ),
          })}
        </p>
      )}

      {admin && openReports !== null && openReports > 0 && (
        <p className="text-small">
          <Link href="/account#market" className="link">
            {t("report.admin.openLink", { count: openReports })}
          </Link>
        </p>
      )}

      {trading && (
        <MarketTrading
          server={server}
          query={address.query}
          starCode={tradeCode}
          sheetOpen={listing}
          onOpenSheet={openList}
          onCloseSheet={closeList}
          onRemember={rememberTradeCode}
          onClearQuery={() => change((current) => ({ ...current, query: "" }))}
          money={money}
          showsPosts={scanning.state?.available === true}
        />
      )}
      {!trading && !data && !failed && (view === "goods" ? <GridSkeleton /> : <RowSkeleton />)}
      {!trading && failed && (
        <div className="panel flex flex-col items-start gap-2">
          <p role="alert" className="text-small">
            {t("board.unreachable")}
          </p>
          <Button variant="secondary" onClick={reload} className="border border-line-strong bg-paper">
            {fb("retry")}
          </Button>
        </div>
      )}
      {!trading && data && (
        <div
          aria-busy={waiting}
          className={cn("transition-opacity duration-150", waiting && "opacity-60")}
        >
          {view === "goods" && !empty && (
            <GoodsGrid
              goods={data.shop}
              sorts={goodSorts(data.partner !== null && data.partner.shopUntil !== null)}
              sort={sort}
              onSort={setSort}
              locale={locale}
              money={money}
              onOpen={(id) => openItem("goods", id)}
            />
          )}
          {view === "crops" && (!empty || (wanted.length > 0 && !outOfDate)) && (
            <CropsView
              crops={data.crops}
              wanted={wanted}
              catalog={catalog}
              locale={locale}
              money={money}
              onOpen={(id) => openItem("crops", id)}
            />
          )}
          {empty && (
            <EmptyState
              mark="market"
              role={outOfDate ? "status" : undefined}
              className="mt-3"
              action={
                <>
                  {elsewhere > 0 && (
                    <Button
                      variant="secondary"
                      size="compact"
                      onClick={() =>
                        change((current) => ({
                          ...current,
                          view: view === "crops" ? "goods" : "crops",
                          item: null,
                        }))
                      }
                    >
                      {t("board.seeView", { place: t(view === "crops" ? "views.goods" : "views.crops") })}
                    </Button>
                  )}
                  {settled && !mine?.listing && (
                    <Button size="compact" onClick={openList}>
                      {t("share.open")}
                    </Button>
                  )}
                </>
              }
            >
              {emptyText}
            </EmptyState>
          )}
        </div>
      )}

      {openCrop && (
        <MarketItemSheet
          name={localize(openCrop.name, locale)}
          art={cropArt(openCrop)}
          href={openCrop.entity ? entityHref(openCrop.entity) : undefined}
          price={
            <span className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
              {openPrice !== null && !nobodyLeft && <b className="font-extrabold">{money(openPrice)}</b>}
              {openCrop.best !== null && (
                <span className="text-muted">
                  {t("board.range", { min: openCrop.min, max: openCrop.max })}
                </span>
              )}
              {openCrop.wanted && <Status kind="verified">{t("board.wanted")}</Status>}
            </span>
          }
          count={t("sheet.buyers", { count: openOffers.planets })}
          failed={t("sheet.buyersFailed")}
          listed={openOffers}
          offerPrice={offerPrice}
          empty={listCta}
          {...sheetTools}
        />
      )}
      {openGood && (
        <MarketItemSheet
          name={localize(openGood.name, locale)}
          art={artOf(openGood)}
          href={entityHref(openGood)}
          price={<PriceFrom best={nobodyLeft ? null : openGood.best} usual={openGood.price} money={money} />}
          count={t("sheet.sellers", { count: openOffers.planets })}
          failed={t("sheet.sellersFailed")}
          listed={openOffers}
          offerPrice={offerPrice}
          empty={listCta}
          {...sheetTools}
        />
      )}
      {sought && !listing && (
        <MarketItemSheet
          name={sought.name}
          art={"shelf" in sought ? artOf(sought) : cropArt(sought)}
          price={null}
          count={t("search.notPosted")}
          failed=""
          listed={nothingOffered}
          offerPrice={offerPrice}
          empty={listCta}
          {...sheetTools}
        />
      )}
      {!trading && listing && memory && (
        <MarketListSheet
          key={`${mine?.listing?.id ?? "new"}:${formReady}`}
          catalog={catalog}
          listing={mine?.listing ?? null}
          scanning={scanning}
          signedOut={!userId}
          savedServer={remembered}
          money={money}
          initial={draftOf(mine?.listing ?? null, memory, friendCard?.card ?? null, player, server)}
          ready={formReady}
          updating={Boolean(mine?.listing)}
          recent={memory.recent}
          now={now}
          onSubmit={saveListing}
          onRemove={mine?.listing ? removeOwn : null}
          removing={busy}
          share={share}
          onClose={closeList}
        />
      )}
      </PageBody>
    </>
  );
}
