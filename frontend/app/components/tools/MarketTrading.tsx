"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { RefreshCw, Search, X } from "lucide-react";
import { useAccount } from "@/app/components/account/account-store";
import { Notice } from "@/app/components/contribute/shared";
import { useShellStrings } from "@/app/components/shell/strings";
import { ConfirmButton } from "@/app/components/tools/FriendBoard";
import { ReportButton, ReportForm } from "@/app/components/tools/MarketReport";
import { OfficialPosts } from "@/app/components/tools/OfficialPosts";
import { TradeSheet } from "@/app/components/tools/TradeSheet";
import {
  Button,
  CopyText,
  EmptyState,
  IconTile,
  Segmented,
  Status,
  Tag,
  buttonClasses,
} from "@/app/components/ui";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { isServer, type GameServer } from "@/lib/daily-reset";
import { editorApi, signInHref, type OwnTradeListing, type TradeListing } from "@/lib/editor-api";
import { entityHref, type PageLink } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { MAX_MARKET_QUERY } from "@/lib/market-board";
import {
  TRADE_FILTERS,
  TRADE_PATH,
  TRADE_PER_KIND,
  TRADE_SEARCH_MAX,
  ownCount,
  type TradeFilter,
} from "@/lib/trade";
import type { EntityKind } from "@/types/game-data";

const SEARCH_DELAY = 350;
const TOUCH_BUTTONS = "inline-flex [&_button]:min-h-11!";

interface Query {
  server: GameServer;
  filter: TradeFilter;
  q: string;
  stamp: number;
}

interface Loaded {
  query: Query;
  listings: TradeListing[] | null;
  limit: number;
}

function useDay(): (date: string) => string {
  const format = useSiteFormatter();
  return (date) =>
    format.dateTime(new Date(`${date}T00:00:00Z`), { month: "short", day: "numeric", timeZone: "UTC" });
}

export function TradeSearch({ initial, onChange }: { initial: string; onChange: (query: string) => void }) {
  const t = useTranslations("marketBoard.trading");
  const s = useShellStrings();
  const uid = useId();
  const [text, setText] = useState(initial);
  const latest = useRef(onChange);

  useEffect(() => {
    latest.current = onChange;
  });

  useEffect(() => {
    const timer = window.setTimeout(
      () => latest.current(text.trim().slice(0, MAX_MARKET_QUERY)),
      SEARCH_DELAY,
    );
    return () => window.clearTimeout(timer);
  }, [text]);

  return (
    <div>
      <label htmlFor={`${uid}-input`} className="sr-only">
        {t("searchLabel")}
      </label>
      <div className="flex items-center gap-2 rounded-ctl border border-line-strong bg-paper pr-1 pl-4 transition-colors duration-150 has-[input:focus-visible]:border-ink">
        <Search aria-hidden className="size-4 flex-none text-ink" strokeWidth={2.6} />
        <input
          id={`${uid}-input`}
          type="search"
          inputMode="search"
          enterKeyHint="search"
          value={text}
          maxLength={TRADE_SEARCH_MAX}
          onChange={(event) => setText(event.target.value)}
          placeholder={t("searchPlaceholder")}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className="h-11 min-w-0 flex-1 bg-transparent text-base font-bold text-ink outline-none placeholder:font-semibold placeholder:text-muted sm:text-small [&::-webkit-search-cancel-button]:hidden"
        />
        {text && (
          <button
            type="button"
            onClick={() => setText("")}
            aria-label={s.searchClear}
            className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-ctl text-ink hover:bg-raise"
          >
            <X aria-hidden className="size-4" strokeWidth={2.8} />
          </button>
        )}
      </div>
    </div>
  );
}

function TradeCard({
  listing,
  mine,
  admin,
  onDelete,
  onRemove,
}: {
  listing: TradeListing;
  mine: boolean;
  admin: boolean;
  onDelete: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const t = useTranslations("marketBoard.trading");
  const trade = useTranslations("tradeBoard");
  const fb = useTranslations("friendBoard");
  const records = useTranslations("catchRecords");
  const profit = useTranslations("profit");
  const format = useSiteFormatter();
  const locale = useLocale() as Locale;
  const day = useDay();
  const [reporting, setReporting] = useState(false);
  const link = { kind: listing.item.kind, slug: listing.item.slug } as PageLink;
  const art = {
    id: listing.item.id,
    kind: listing.item.kind as EntityKind,
    ...(listing.item.icon ? { icon: listing.item.icon } : {}),
  };

  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-ctl border border-line-strong bg-paper p-3">
      <div className="flex min-w-0 items-start gap-2.5">
        <IconTile entity={art} size="md" className="flex-none" />
        <div className="min-w-0 flex-1">
          <h3 className="text-small leading-tight break-words">
            <Link href={entityHref(link)} className="link">
              {localize(listing.item.name, locale)}
            </Link>{" "}
            <span className="font-extrabold tabular-nums">×{listing.quantity}</span>
          </h3>
          <p className="text-fine font-bold tabular-nums">
            {listing.price === null
              ? trade("noPrice")
              : trade("priceEach", { price: format.number(listing.price), coin: profit("dough") })}
          </p>
        </div>
        <Tag
          className={cn(
            "flex-none",
            listing.kind === "sell"
              ? "bg-tag-positive text-tag-positive-ink"
              : "bg-tag-warning text-tag-warning-ink",
          )}
        >
          {trade(`kinds.${listing.kind}`)}
        </Tag>
      </div>
      {listing.note && <p className="text-small break-words">{listing.note}</p>}
      <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-1">
        <span className={TOUCH_BUTTONS}>
          <CopyText text={listing.starCode} label={fb("copy", { code: listing.starCode })} />
        </span>
        {mine && <Status kind="added">{fb("mine")}</Status>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
        <p className="min-w-0 text-fine text-muted">
          {fb("posted", { date: day(listing.postedOn) })}
          <span aria-hidden> · </span>
          {t("comesDown", { date: day(listing.expiresOn) })}
        </p>
        <div className="flex flex-none flex-wrap items-center gap-2">
          {mine ? (
            <span className={TOUCH_BUTTONS}>
              <ConfirmButton
                label={records("delete")}
                confirmLabel={fb("deleteYes")}
                cancelLabel={fb("keep")}
                onConfirm={() => onDelete(listing.id)}
              />
            </span>
          ) : (
            <ReportButton
              listingId={listing.id}
              controls={`trade-report-${listing.id}`}
              open={reporting}
              onToggle={() => setReporting(!reporting)}
            />
          )}
          {admin && (
            <span className={TOUCH_BUTTONS}>
              <ConfirmButton
                danger
                label={fb("remove")}
                confirmLabel={fb("removeYes")}
                cancelLabel={fb("keep")}
                onConfirm={() => onRemove(listing.id)}
              />
            </span>
          )}
        </div>
      </div>
      {reporting && (
        <ReportForm
          id={`trade-report-${listing.id}`}
          listingId={listing.id}
          trade
          onClose={() => setReporting(false)}
        />
      )}
    </li>
  );
}

export function MarketTrading({
  server,
  query,
  starCode,
  sheetOpen,
  onOpenSheet,
  onCloseSheet,
  onRemember,
  onClearQuery,
  money,
  showsPosts,
}: {
  server: GameServer;
  query: string;
  starCode: string;
  sheetOpen: boolean;
  onOpenSheet: () => void;
  onCloseSheet: () => void;
  onRemember: (code: string) => void;
  onClearQuery: () => void;
  money: (amount: number) => string;
  showsPosts: boolean;
}) {
  const t = useTranslations("marketBoard.trading");
  const board = useTranslations("marketBoard.board");
  const posts = useTranslations("marketBoard.officialPosts");
  const trade = useTranslations("tradeBoard");
  const fb = useTranslations("friendBoard");
  const records = useTranslations("catchRecords");
  const serverName = useTranslations("server.names");
  const locale = useLocale() as Locale;
  const day = useDay();
  const uid = useId();
  const account = useAccount({ eager: true });
  const me = account.status === "signedIn" ? account.me.user : null;
  const userId = me?.id ?? null;
  const admin = me?.role === "admin";
  const [filter, setFilter] = useState<TradeFilter>("all");
  const [stamp, setStamp] = useState(0);
  const [postsOpen, setPostsOpen] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [own, setOwn] = useState<{ key: string; listings: OwnTradeListing[] } | null>(null);
  const [notice, setNotice] = useState<{ tone: "done" | "error"; text: string } | null>(null);
  const request = useMemo<Query>(() => ({ server, filter, q: query, stamp }), [server, filter, query, stamp]);
  const ownKey = `${userId}:${stamp}`;

  useEffect(() => {
    let current = true;
    editorApi
      .tradeListings({
        server: request.server,
        q: request.q,
        ...(request.filter === "all" ? {} : { kind: request.filter }),
      })
      .then((list) => {
        if (current) setLoaded({ query: request, listings: list.listings, limit: list.limit });
      })
      .catch(() => {
        if (current) setLoaded({ query: request, listings: null, limit: 0 });
      });
    return () => {
      current = false;
    };
  }, [request]);

  useEffect(() => {
    if (!userId) return;
    let current = true;
    editorApi
      .myTradeListings()
      .then((mine) => {
        if (current) setOwn({ key: ownKey, listings: mine.listings });
      })
      .catch(() => {
        if (current) setOwn({ key: ownKey, listings: [] });
      });
    return () => {
      current = false;
    };
  }, [userId, ownKey]);

  const reload = () => setStamp((value) => value + 1);
  const waiting = loaded?.query !== request;
  const shown = loaded?.listings ?? null;
  const mine = userId && own ? own.listings : [];
  const mineIds = new Set(mine.map((listing) => listing.id));
  const filtered = request.q !== "" || request.filter !== "all";
  const failedLoad = loaded !== null && !waiting && loaded.listings === null;
  const serverLabel = serverName(server);

  async function act(run: () => Promise<unknown>) {
    try {
      await run();
      setNotice(null);
    } catch {
      setNotice({ tone: "error", text: t("deleteFailed") });
    }
    reload();
  }

  function saved(listing: OwnTradeListing) {
    onCloseSheet();
    if (filter !== "all" && filter !== listing.kind) setFilter("all");
    setNotice({ tone: "done", text: t("saved") });
    reload();
  }

  const posting =
    account.status === "signedOut" ? (
      <a rel="nofollow" href={signInHref(TRADE_PATH)} className={buttonClasses({ size: "compact" })}>
        {fb("signIn")}
      </a>
    ) : (
      <Button size="compact" onClick={onOpenSheet}>
        {t("open")}
      </Button>
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Segmented
          legend={t("kindLegend")}
          name={`${uid}-filter`}
          value={filter}
          onChange={setFilter}
          options={TRADE_FILTERS.map((each) => ({
            value: each,
            label: each === "all" ? t("all") : trade(`kinds.${each}`),
          }))}
          className="sm:w-[22rem]"
        />
        {showsPosts && (
          <Button variant="secondary" size="compact" onClick={() => setPostsOpen(true)} className="max-sm:w-full">
            {posts("open")}
          </Button>
        )}
        <div className="flex min-w-0 items-center justify-between gap-2 sm:flex-1 sm:justify-end">
          <p role="status" className="text-fine font-bold text-muted tabular-nums">
            {shown && shown.length > 0 && !waiting ? t("status", { count: shown.length, server: serverLabel }) : ""}
          </p>
          <button
            type="button"
            onClick={reload}
            aria-label={board("refresh")}
            title={board("refresh")}
            className="inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-ctl border border-line-strong bg-chip text-ink transition-colors duration-150 hover:border-line-strong"
          >
            <RefreshCw aria-hidden className={cn("size-4", waiting && "animate-spin")} strokeWidth={2.6} />
          </button>
        </div>
      </div>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      {failedLoad && (
        <div className="flex flex-col items-start gap-2 rounded-ctl border border-line-strong p-3">
          <p role="alert" className="text-small">
            {t("loadFailed")}
          </p>
          <Button variant="secondary" size="compact" onClick={reload} className="border border-line-strong bg-paper">
            {fb("retry")}
          </Button>
        </div>
      )}
      {!loaded && (
        <p role="status" className="text-small text-muted">
          {trade("loading")}
        </p>
      )}
      {shown && shown.length === 0 && !waiting && (
        <EmptyState
          mark="trade"
          action={
            filtered ? (
              <Button
                variant="secondary"
                size="compact"
                onClick={() => {
                  setFilter("all");
                  onClearQuery();
                }}
              >
                {fb("showAll")}
              </Button>
            ) : (
              posting
            )
          }
        >
          {filtered ? t("emptyFiltered") : t("emptyServer", { server: serverLabel })}
        </EmptyState>
      )}
      {shown && shown.length > 0 && (
        <ul
          aria-busy={waiting}
          className={cn(
            "grid gap-2.5 transition-opacity duration-150 sm:grid-cols-2 lg:grid-cols-3",
            waiting && "opacity-60",
          )}
        >
          {shown.map((listing) => (
            <TradeCard
              key={listing.id}
              listing={listing}
              mine={mineIds.has(listing.id)}
              admin={admin}
              onDelete={(id) => act(() => editorApi.deleteTradeListing(id))}
              onRemove={(id) => act(() => editorApi.removeTradeListing(id))}
            />
          ))}
        </ul>
      )}
      {shown && loaded && shown.length >= loaded.limit && loaded.limit > 0 && (
        <p className="text-fine text-muted">{trade("capped", { count: loaded.limit })}</p>
      )}
      <p className="text-fine text-muted">{t("kind")}</p>

      {userId && own && (
        <details open className="rounded-ctl border border-line-strong bg-paper p-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-subhead font-extrabold [&::-webkit-details-marker]:hidden">
            {t("yourTrades")}
            <span className="text-fine font-bold text-muted tabular-nums">
              {t("yourCounts", {
                selling: ownCount(mine, "sell"),
                wanted: ownCount(mine, "wanted"),
                max: TRADE_PER_KIND,
              })}
            </span>
          </summary>
          {mine.length === 0 ? (
            <p className="text-small text-muted">{t("yourEmpty")}</p>
          ) : (
            <ul className="mt-1 flex flex-col">
              {mine.map((listing) => (
                <li
                  key={listing.id}
                  className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 border-t border-line py-1.5 text-small first:border-t-0"
                >
                  <span className="min-w-0 font-bold break-words">
                    {localize(listing.item.name, locale)} ×{listing.quantity}
                  </span>
                  <Tag>{trade(`kinds.${listing.kind}`)}</Tag>
                  {isServer(listing.server) && <Tag>{serverName(listing.server)}</Tag>}
                  <span className="text-fine text-muted">{t("comesDown", { date: day(listing.expiresOn) })}</span>
                  {listing.hidden && <Status kind="updated">{t("hidden")}</Status>}
                  <span className={cn("ml-auto", TOUCH_BUTTONS)}>
                    <ConfirmButton
                      label={records("delete")}
                      confirmLabel={fb("deleteYes")}
                      cancelLabel={fb("keep")}
                      onConfirm={() => act(() => editorApi.deleteTradeListing(listing.id))}
                    />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </details>
      )}

      {postsOpen && (
        <OfficialPosts shownServer={server} money={money} onClose={() => setPostsOpen(false)} />
      )}
      {sheetOpen && (
        <TradeSheet
          key={starCode}
          server={server}
          knownCode={starCode}
          own={mine}
          onSaved={saved}
          onRemember={onRemember}
          onClose={onCloseSheet}
        />
      )}
    </div>
  );
}
