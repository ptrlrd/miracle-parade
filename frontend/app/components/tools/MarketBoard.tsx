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
import { ChevronRight, RefreshCw, Sprout, Store } from "lucide-react";
import { useAccount } from "@/app/components/account/account-store";
import { Notice } from "@/app/components/contribute/shared";
import { setServer, useServer } from "@/app/components/server/server-store";
import { useAddressState } from "@/app/components/tools/calculator-parts";
import { ConfirmButton } from "@/app/components/tools/FriendBoard";
import { MarketItemSheet } from "@/app/components/tools/MarketItemSheet";
import { MarketListSheet } from "@/app/components/tools/MarketListSheet";
import { MarketShareCard } from "@/app/components/tools/MarketShareCard";
import {
  GridSkeleton,
  PriceFrom,
  RangeMeter,
  RowSkeleton,
  type PlanetOffer,
} from "@/app/components/tools/MarketParts";
import { MarketSearch } from "@/app/components/tools/MarketSearch";
import {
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
  SectionMark,
  Segmented,
  Select,
  Status,
  Tag,
  chipClasses,
} from "@/app/components/ui";
import { usePlanetSaves } from "@/app/components/account/planet-saved";
import { usePlayer } from "@/app/components/account/player-store";
import type { Locale } from "@/i18n/locales";
import type { PlayerProfile } from "@/lib/player-profile";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { FRIEND_NAME_MAX } from "@/lib/friend-card";
import { SERVERS, isServer, type GameServer } from "@/lib/daily-reset";
import {
  ApiError,
  editorApi,
  type MarketBoardData,
  type MarketCropEntry,
  type MarketShopEntry,
  type OwnFriendCard,
  type OwnMarketListing,
  type PassportState,
  signInHref,
} from "@/lib/editor-api";
import { passportStamp } from "@/lib/passport-stamp";
import { marketCardPath, passportCardPath } from "@/lib/share-card/market";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import {
  GOOD_SORTS,
  MARKET_VIEWS,
  PRICE_CHANGE_LOCAL_HOURS,
  RESET_LOCAL_HOURS,
  SHARE_ANCHOR,
  SHARE_ANCHORS,
  buildMarketSearch,
  cropArt,
  goodKinds,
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
  type MarketMemory,
  type MarketView,
} from "@/lib/market-board";
import type { EntityKind } from "@/types/game-data";

const HASH_EVENT = "hashchange";
const GRID_PAGE = 24;
const VIEW_ICONS = { crops: Sprout, goods: Store } as const;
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

function useAge(now: number | null): (savedAt: string) => string {
  const format = useSiteFormatter();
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
  sort,
  onSort,
  locale,
  money,
  onOpen,
}: {
  goods: readonly MarketShopEntry[];
  sort: GoodSort;
  onSort: (sort: GoodSort) => void;
  locale: Locale;
  money: (amount: number) => string;
  onOpen: (id: string) => void;
}) {
  const t = useTranslations("marketBoard");
  const nav = useTranslations("nav");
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
          {GOOD_SORTS.map((each) => (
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
  onList,
}: {
  crops: readonly MarketCropEntry[];
  wanted: readonly string[];
  catalog: MarketCatalog;
  locale: Locale;
  money: (amount: number) => string;
  onOpen: (id: string) => void;
  onList: () => void;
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
            const body = (
              <>
                <span className="flex items-center gap-3">
                  <IconTile entity={cropArt(entry ?? crop)} size="md" />
                  <span className="min-w-0 flex-1 font-display text-lead leading-tight font-extrabold break-words">
                    {crop.name}
                  </span>
                  <span className="flex-none font-display text-headline leading-none font-extrabold tabular-nums">
                    {entry ? money(entry.best) : ""}
                  </span>
                </span>
                {entry && <RangeMeter price={entry.best} min={crop.min} max={crop.max} />}
                <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-fine text-muted tabular-nums">
                  <span>
                    {t("board.range", { min: crop.min, max: crop.max })}
                    {entry && (
                      <>
                        <span aria-hidden> · </span>
                        {t("board.planets", { count: entry.planets })}
                      </>
                    )}
                  </span>
                  {!entry ? (
                    <span className="font-bold">{t("crops.noPrice")}</span>
                  ) : entry.best >= crop.max ? (
                    <Tag className="bg-tag-positive text-tag-positive-ink">{t("board.topPrice")}</Tag>
                  ) : (
                    <span>{t("board.best")}</span>
                  )}
                </span>
              </>
            );
            return (
              <li key={crop.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => (entry ? onOpen(crop.id) : onList())}
                  className="tile tile-lift flex h-full w-full cursor-pointer flex-col justify-center gap-2 p-3 text-left"
                >
                  {body}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {others.length > 0 && (
        <section className="flex flex-col gap-2">
          {wantedCrops.length > 0 && <LeafHeading as="h3" title={t("crops.others")} tone="gallery" className="mb-0" />}
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((entry) => (
              <li key={entry.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => onOpen(entry.id)}
                  className="flex min-h-14 w-full cursor-pointer items-center gap-2.5 rounded-ctl border-2 border-line bg-paper px-2.5 py-1.5 text-left transition-colors duration-150 hover:border-line-strong"
                >
                  <IconTile entity={cropArt(entry)} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block leading-tight font-extrabold break-words">
                      {localize(entry.name, locale)}
                    </span>
                    <span className="block text-fine text-muted tabular-nums">
                      {t("board.range", { min: entry.min, max: entry.max })}
                    </span>
                  </span>
                  <span className="flex-none font-display text-lead font-extrabold tabular-nums">
                    {money(entry.best)}
                  </span>
                  <ChevronRight aria-hidden className="size-4 flex-none text-muted" strokeWidth={3} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function MarketBoard({
  catalog,
  currency,
  heading,
}: {
  catalog: MarketCatalog;
  currency: string | null;
  heading: ReactNode;
}) {
  const t = useTranslations("marketBoard");
  const fb = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const serverShort = useTranslations("server.short");
  const locale = useLocale() as Locale;
  const format = useSiteFormatter();
  const uid = useId();
  const remembered = useServer();
  const now = useMinuteClock();
  const money = useMoney(currency);
  const age = useAge(now);
  const saveErrorText = useSaveErrorText();
  const memory = useMarketMemory();
  const player = usePlayer();
  const planetSaves = usePlanetSaves();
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
  const [passport, setPassport] = useState<{ userId: string; state: PassportState } | null>(null);
  const [friend, setFriend] = useState<{ userId: string; card: OwnFriendCard | null } | null>(null);
  const [notice, setNotice] = useState<FormNotice | null>(null);
  const [busy, setBusy] = useState(false);
  const [sort, setSort] = useState<GoodSort>("listed");
  const [openReports, setOpenReports] = useState<number | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (!admin) return;
    if (window.location.hash === "#reports") {
      router.replace("/account#market");
      return;
    }
    let current = true;
    editorApi
      .marketReports()
      .then((found) => {
        if (current) setOpenReports(found.listings.length);
      })
      .catch(() => {
        if (current) setOpenReports(null);
      });
    return () => {
      current = false;
    };
  }, [admin, stamp, router]);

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
      .passportState()
      .then((state) => {
        if (current) setPassport({ userId, state });
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [userId, planetSaves]);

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
  const openList = () => {
    setNotice(null);
    change((current) => ({ ...current, share: true, item: null }));
  };
  const closeList = () => {
    shareHash.clear();
    change((current) => ({ ...current, share: false }));
  };
  const openItem = (view: MarketView, id: string) =>
    change((current) => ({ ...current, view, item: id, query: "" }));
  const closeItem = () => change((current) => ({ ...current, item: null }));

  const mine = own && own.key === ownerKey ? own : null;
  const friendCard = friend && friend.userId === userId ? friend : null;
  const formReady = mine !== null && memory !== null && (!userId || friendCard !== null);
  const waiting = loaded?.server !== server || loaded.stamp !== stamp;
  const data = loaded && loaded.server === server ? loaded.data : null;
  const failed = loaded !== null && !waiting && loaded.data === null;
  const view = address.view;
  const listing = address.share || shareHash.open;

  async function saveListing(fields: MarketListingFields): Promise<string | null> {
    if (!memory || ownerKey === null) return fb("errors.failed");
    try {
      const saved = await editorApi.saveMarketListing(fields, token);
      const kept = userId ? "" : (saved.token ?? token);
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
      setOwn({ key: `${userId ?? ""}|${kept}`, listing: saved.listing });
      setNotice({ tone: "done", text: t("share.saved") });
      closeList();
      if (isServer(saved.listing.server)) pickServer(saved.listing.server);
      reload();
      return null;
    } catch (error) {
      return saveErrorText(error);
    }
  }

  async function changePassportUid(shown: boolean): Promise<boolean> {
    if (!userId) return false;
    try {
      setPassport({ userId, state: await editorApi.setPassportUid(shown) });
      return true;
    } catch {
      return false;
    }
  }

  async function changePassportShape(shape: "wide" | "tall"): Promise<boolean> {
    if (!userId) return false;
    try {
      setPassport({ userId, state: await editorApi.setPassportShape(shape) });
      return true;
    } catch {
      return false;
    }
  }

  async function refreshOwn() {
    if (ownerKey === null) return;
    if (userId) {
      editorApi
        .passportState()
        .then((state) => setPassport({ userId, state }))
        .catch(() => undefined);
    }
    try {
      setOwn({ key: ownerKey, listing: (await editorApi.myMarketListing(token)).listing });
    } catch {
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

  const searchIndex = useMemo(
    () =>
      buildMarketSearch({ crops: data?.crops ?? [], goods: data?.shop ?? [], catalog, locale }),
    [data, catalog, locale],
  );
  const wanted = useMemo(
    () => [...new Set((now === null ? [] : wantedGroups(catalog.periods, server, now)).flat())],
    [catalog.periods, server, now],
  );
  const wantedNames = wanted.flatMap(
    (id) => catalog.crops.find((crop) => crop.id === id)?.name ?? [],
  );
  const turn =
    now === null
      ? null
      : timeLeft(
          nextTurn(server, view === "crops" ? PRICE_CHANGE_LOCAL_HOURS : RESET_LOCAL_HOURS, now),
          now,
        );
  const status = [
    view === "goods" && data ? t("board.items", { count: data.shop.length }) : null,
    data ? t("board.planets", { count: data.planets }) : null,
    turn ? t(view === "crops" ? "board.pricesChangeIn" : "board.restocksIn", turn) : null,
  ].filter((part): part is string => part !== null);

  const openCrop = view === "crops" ? data?.crops.find((crop) => crop.id === address.item) : undefined;
  const openGood = view === "goods" ? data?.shop.find((good) => good.id === address.item) : undefined;
  const sought =
    address.item && data && !openCrop && !openGood
      ? (view === "crops" ? catalog.crops : catalog.goods).find((each) => each.id === address.item)
      : undefined;
  const sheetTools = {
    age,
    ownId: mine?.listing?.id ?? null,
    admin,
    onRemove: removeListing,
    onClose: closeItem,
  };
  const offerPrice = (offer: PlanetOffer) =>
    offer.price === null ? null : <b className="text-ink tabular-nums">{money(offer.price)}</b>;
  const listCta = (
    <div className="flex flex-col items-start gap-2.5 py-2">
      <p className="text-small text-muted">
        {t("board.notPosted", { name: sought?.name ?? "" })}
      </p>
      <Button onClick={openList}>{t("share.open")}</Button>
    </div>
  );

  const ownPassport = passport && passport.userId === userId ? passport.state : null;
  const passportHref = !settled
    ? null
    : !userId
      ? signInHref("/account#passport")
      : mine?.listing && !mine.listing.hidden
        ? "#my-passport"
        : "/account#passport";
  const empty = data !== null && (view === "crops" ? data.crops.length : data.shop.length) === 0;

  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      <header id={SHARE_ANCHOR} className="flex scroll-mt-24 flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="min-w-0">{heading}</div>
          <div className="flex flex-none flex-wrap items-center gap-x-4 gap-y-1">
            {passportHref !== null &&
              (userId && !passportHref.startsWith("#") ? (
                <Link href="/account#passport" className="link text-small font-bold">
                  {t("share.makePassport")}
                </Link>
              ) : (
                <a href={passportHref} rel={userId ? undefined : "nofollow"} className="link text-small font-bold">
                  {t("share.makePassport")}
                </a>
              ))}
            <Button onClick={openList} className="flex-none">
              {mine?.listing ? t("share.update") : t("share.open")}
            </Button>
          </div>
        </div>
        <details className="group/about min-w-0 text-small">
          <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-2 [&::-webkit-details-marker]:hidden">
            <span>{t("short")}</span>
            <span className="link inline-flex min-h-8 items-center gap-0.5 text-fine">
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
      </header>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      {mine?.listing && (
        <section id="my-passport" aria-labelledby={`${uid}-own`} className="panel flex scroll-mt-24 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <SectionMark tone="gallery" className="size-[1.375rem]" />
            <h2 id={`${uid}-own`} className="text-subhead">
              {t("own.title")}
            </h2>
            <span className="font-display text-small font-extrabold tracking-wide tabular-nums">
              {mine.listing.starCode}
            </span>
            {isServer(mine.listing.server) && <Tag>{serverName(mine.listing.server)}</Tag>}
            <span className="text-fine text-muted">{age(mine.listing.savedAt)}</span>
          </div>
          <p className="text-fine tabular-nums">
            {t("own.summary", {
              crops: mine.listing.crops.length,
              goods: mine.listing.shop.length,
            })}
          </p>
          {mine.listing.cropsExpired && <Notice>{t("own.cropsExpired")}</Notice>}
          {mine.listing.shopExpired && <Notice>{t("own.shopExpired")}</Notice>}
          {mine.listing.hidden && <Notice>{t("own.hidden")}</Notice>}
          {!mine.listing.hidden && (
            <MarketShareCard
              name={mine.listing.id}
              cardPath={(format) =>
                ownPassport ? passportCardPath(ownPassport.token, format) : marketCardPath(mine.listing!.id, format)
              }
              stamp={passportStamp([
                mine.listing.savedAt,
                planetSaves,
                ownPassport?.showUid,
                ownPassport?.kind,
                ownPassport?.shape,
              ])}
              kind={mine.listing.kind}
              photo={mine.listing.photo}
              onPhotoChange={() => void refreshOwn()}
              shape={
                ownPassport ? { value: ownPassport.shape ?? "wide", onChange: changePassportShape } : undefined
              }
              uid={
                userId
                  ? { available: player.uid !== "", shown: ownPassport?.showUid ?? false, onChange: changePassportUid }
                  : null
              }
            />
          )}
          <div>
            <ConfirmButton
              label={t("own.remove")}
              confirmLabel={fb("removeYes")}
              cancelLabel={fb("keep")}
              disabled={busy}
              onConfirm={removeOwn}
            />
          </div>
        </section>
      )}

      <div className="sticky top-[calc(var(--spacing-header)-0.375rem)] z-20 -mx-3.5 grid gap-1.5 border-b-2 border-line bg-sheet px-3.5 pt-3 pb-2 sm:-mx-[1.625rem] sm:px-[1.625rem] md:grid-cols-2 lg:grid-cols-[auto_auto_minmax(0,1fr)] lg:items-center">
        <Segmented
          legend={t("viewLegend")}
          name={`${uid}-view`}
          value={view}
          onChange={(next) => change((current) => ({ ...current, view: next, item: null }))}
          options={MARKET_VIEWS.map((id) => ({
            value: id,
            label: t(`views.${id}`),
            icon: VIEW_ICONS[id],
          }))}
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
        </div>
      </div>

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
        </div>
        <button
          type="button"
          onClick={reload}
          aria-label={t("board.refresh")}
          title={t("board.refresh")}
          className="inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border-2 border-line bg-chip text-ink transition-colors duration-150 hover:border-line-strong"
        >
          <RefreshCw aria-hidden className={cn("size-4", waiting && "animate-spin")} strokeWidth={2.6} />
        </button>
      </div>

      {admin && openReports !== null && openReports > 0 && (
        <p className="text-small">
          <Link href="/account#market" className="link">
            {t("report.admin.openLink", { count: openReports })}
          </Link>
        </p>
      )}

      {!loaded && (view === "goods" ? <GridSkeleton /> : <RowSkeleton />)}
      {failed && (
        <div className="panel flex flex-col items-start gap-2">
          <p role="alert" className="text-small">
            {t("board.unreachable")}
          </p>
          <Button variant="secondary" onClick={reload}>
            {fb("retry")}
          </Button>
        </div>
      )}
      {data && (
        <div
          aria-busy={waiting}
          className={cn("transition-opacity duration-150", waiting && "opacity-60")}
        >
          {view === "goods" && !empty && (
            <GoodsGrid
              goods={data.shop}
              sort={sort}
              onSort={setSort}
              locale={locale}
              money={money}
              onOpen={(id) => openItem("goods", id)}
            />
          )}
          {view === "crops" && (!empty || wanted.length > 0) && (
            <CropsView
              crops={data.crops}
              wanted={wanted}
              catalog={catalog}
              locale={locale}
              money={money}
              onOpen={(id) => openItem("crops", id)}
              onList={openList}
            />
          )}
          {empty && (
            <EmptyState
              mark="market"
              className="mt-3"
              action={
                <>
                  {data.planets > 0 && (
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
                  <Button size="compact" onClick={openList}>
                    {t("share.open")}
                  </Button>
                </>
              }
            >
              {data.planets > 0
                ? t(view === "crops" ? "board.onlyGoods" : "board.onlyCrops", {
                    count: data.planets,
                    place: t(view === "crops" ? "views.goods" : "views.crops"),
                  })
                : view === "crops"
                  ? t("board.emptyCrops")
                  : t("board.emptyGoods")}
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
              <b className="font-extrabold">{money(openCrop.best)}</b>
              <span className="text-muted">
                {t("board.range", { min: openCrop.min, max: openCrop.max })}
              </span>
              {openCrop.wanted && <Status kind="verified">{t("board.wanted")}</Status>}
            </span>
          }
          count={t("sheet.buyers", { count: openCrop.planets })}
          offers={openCrop.offers}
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
          price={<PriceFrom best={openGood.best} usual={openGood.price} money={money} />}
          count={t("sheet.sellers", { count: openGood.planets })}
          offers={openGood.offers}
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
          offers={[]}
          offerPrice={offerPrice}
          empty={listCta}
          {...sheetTools}
        />
      )}
      {listing && memory && (
        <MarketListSheet
          key={`${mine?.listing?.id ?? "new"}:${formReady}`}
          catalog={catalog}
          initial={draftOf(mine?.listing ?? null, memory, friendCard?.card ?? null, player, server)}
          ready={formReady}
          updating={Boolean(mine?.listing)}
          recent={memory.recent}
          now={now}
          onSubmit={saveListing}
          onClose={closeList}
        />
      )}
    </div>
  );
}
