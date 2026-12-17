"use client";

import { StarCodeInput } from "@/app/components/ui/StarCodeInput";
import { useEffect, useId, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { useAccount } from "@/app/components/account/account-store";
import { readPlayer } from "@/app/components/account/player-store";
import { Notice } from "@/app/components/contribute/shared";
import { ConfirmButton, CopyCode } from "@/app/components/tools/FriendBoard";
import { ItemPicker } from "@/app/components/tools/ItemPicker";
import { Segmented } from "@/app/components/ui/Segmented";
import {
  Button,
  EmptyState,
  IconTile,
  LeafHeading,
  Select,
  Status,
  Tag,
  TextInput,
  buttonClasses,
} from "@/app/components/ui";
import { BoardRules } from "@/app/components/tools/BoardRules";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { isServer } from "@/lib/daily-reset";
import {
  ApiError,
  editorApi,
  signInHref,
  type OwnTradeListing,
  type TradeListing,
} from "@/lib/editor-api";
import { entityHref, type PageLink } from "@/lib/entity-links";
import { FRIEND_NOTE_MAX, FRIEND_SERVERS, retargetStarCode, textLength, tidyText } from "@/lib/friend-card";
import { localize } from "@/lib/localize";
import type { IndexEntry } from "@/lib/search-index";
import { TRADE_KINDS, TRADE_PATH, checkTrade, type TradeDraft, type TradeKind } from "@/lib/trade";
import type { EntityKind } from "@/types/game-data";

const SEARCH_DELAY = 350;

interface Query {
  kind: TradeKind;
  server: string;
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

function emptyDraft(): TradeDraft {
  const player = readPlayer();
  return { item: "", quantity: "1", price: "", server: player.server, starCode: player.starCode, note: "" };
}

function ListingForm({ kind, onSaved }: { kind: TradeKind; onSaved: () => void }) {
  const t = useTranslations("tradeBoard");
  const fb = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const profit = useTranslations("profit");
  const uid = useId();
  const [draft, setDraft] = useState<TradeDraft>(emptyDraft);
  const [chosen, setChosen] = useState<IndexEntry | null>(null);
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "done" | "error"; text: string; field?: keyof TradeDraft } | null>(
    null,
  );

  const set = (field: keyof TradeDraft) => (event: { target: { value: string } }) =>
    setDraft({ ...draft, [field]: event.target.value });
  const invalid = (field: keyof TradeDraft) =>
    notice?.tone === "error" && notice.field === field ? true : undefined;

  function errorText(error: unknown): string {
    if (!(error instanceof ApiError)) return fb("errors.failed");
    if (error.status === 429) return fb("errors.slow");
    if (error.status === 401) return fb("errors.signedOut");
    if (error.status === 422) return error.message || fb("errors.refused");
    return fb("errors.failed");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const check = checkTrade(kind, { ...draft, item: chosen?.id ?? "" });
    if (!check.ok) {
      const own = check.error === "item" || check.error === "quantity" || check.error === "price";
      setNotice({
        tone: "error",
        text: own ? t(`errors.${check.error as "item"}`) : fb(`errors.${check.error as "code"}`),
        field: check.field,
      });
      return;
    }
    setBusy(true);
    try {
      await editorApi.addTradeListing(check.listing);
      setNotice({ tone: "done", text: t("saved") });
      setChosen(null);
      setRound(round + 1);
      setDraft({ ...draft, item: "", quantity: "1", price: "", note: "" });
      onSaved();
    } catch (error) {
      setNotice({ tone: "error", text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  const labelClasses = "flex min-w-0 flex-col gap-1 text-small font-bold";

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <ItemPicker key={round} label={t("item")} chosen={chosen} onChoose={setChosen} invalid={invalid("item")} />
        <div className="grid grid-cols-2 gap-3">
          <label className={labelClasses}>
            {t("quantity")}
            <TextInput
              value={draft.quantity}
              onChange={set("quantity")}
              inputMode="numeric"
              maxLength={4}
              autoComplete="off"
              aria-invalid={invalid("quantity")}
              required
            />
          </label>
          <label className={labelClasses}>
            {t("price", { coin: profit("dough") })}
            <TextInput
              value={draft.price}
              onChange={set("price")}
              inputMode="numeric"
              maxLength={7}
              autoComplete="off"
              aria-invalid={invalid("price")}
            />
          </label>
        </div>
        <label className={labelClasses}>
          {fb("server")}
          <Select
            value={isServer(draft.server) ? draft.server : ""}
            onChange={(event) =>
              setDraft({ ...draft, server: event.target.value, starCode: retargetStarCode(draft.starCode, event.target.value) })
            }
            aria-invalid={invalid("server")}
            required
          >
            <option value="">{fb("chooseServer")}</option>
            {FRIEND_SERVERS.map((server) => (
              <option key={server} value={server}>
                {serverName(server)}
              </option>
            ))}
          </Select>
        </label>
        <label className={labelClasses}>
          {fb("starCode")}
          <StarCodeInput
            value={draft.starCode}
            server={draft.server}
            onCode={(code, server) => setDraft({ ...draft, starCode: code, server: server ?? draft.server })}
            aria-invalid={invalid("starCode")}
            aria-describedby={`${uid}-star-hint`}
            required
          />
          <span id={`${uid}-star-hint`} className="text-fine font-normal text-muted">
            {fb("starCodeHint")}
          </span>
        </label>
        <label className={cn(labelClasses, "sm:col-span-2")}>
          <span className="flex items-baseline justify-between gap-2">
            {fb("note")}
            <span className="text-fine font-bold text-muted tabular-nums">
              {textLength(tidyText(draft.note))}/{FRIEND_NOTE_MAX}
            </span>
          </span>
          <TextInput
            value={draft.note}
            onChange={set("note")}
            maxLength={FRIEND_NOTE_MAX * 3}
            autoComplete="off"
            aria-invalid={invalid("note")}
          />
        </label>
      </div>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <div>
        <Button type="submit" disabled={busy} className="min-h-11">
          {busy ? fb("saving") : t("post")}
        </Button>
      </div>
    </form>
  );
}

export function TradeBoard() {
  const t = useTranslations("tradeBoard");
  const fb = useTranslations("friendBoard");
  const codes = useTranslations("codeBoard");
  const records = useTranslations("catchRecords");
  const serverName = useTranslations("server.names");
  const profit = useTranslations("profit");
  const format = useSiteFormatter();
  const locale = useLocale() as Locale;
  const day = useDay();
  const uid = useId();
  const account = useAccount({ eager: true });
  const me = account.status === "signedIn" ? account.me.user : null;
  const userId = me?.id ?? null;
  const admin = me?.role === "admin";

  const [query, setQuery] = useState<Query>({ kind: "sell", server: "", q: "", stamp: 0 });
  const [typed, setTyped] = useState("");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [own, setOwn] = useState<{ key: string; listings: OwnTradeListing[]; perKind: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const kind = query.kind;
  const ownKey = `${userId}:${query.stamp}`;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery((current) => (current.q === typed.trim() ? current : { ...current, q: typed.trim() }));
    }, SEARCH_DELAY);
    return () => window.clearTimeout(timer);
  }, [typed]);

  useEffect(() => {
    let current = true;
    editorApi
      .tradeListings({ kind: query.kind, server: query.server, q: query.q })
      .then((list) => {
        if (current) setLoaded({ query, listings: list.listings, limit: list.limit });
      })
      .catch(() => {
        if (current) setLoaded({ query, listings: null, limit: 0 });
      });
    return () => {
      current = false;
    };
  }, [query]);

  useEffect(() => {
    if (!userId) return;
    let current = true;
    editorApi
      .myTradeListings()
      .then((mine) => {
        if (current) setOwn({ key: ownKey, listings: mine.listings, perKind: mine.perKind });
      })
      .catch(() => {
        if (current) setOwn({ key: ownKey, listings: [], perKind: 0 });
      });
    return () => {
      current = false;
    };
  }, [userId, ownKey]);

  const reload = () => setQuery((current) => ({ ...current, stamp: current.stamp + 1 }));
  const waiting = loaded?.query !== query;
  const listings = loaded?.listings ?? null;
  const shown = listings && loaded?.query.kind === kind ? listings : null;
  const mine = userId && own ? own.listings.filter((listing) => listing.kind === kind) : [];
  const mineIds = new Set(userId && own ? own.listings.map((listing) => listing.id) : []);
  const filtered = Boolean(query.server || query.q);
  const bare = Boolean(shown && shown.length === 0 && !waiting && !filtered && !typed);
  const coin = profit("dough");

  async function act(run: () => Promise<unknown>) {
    try {
      await run();
      setFailed(false);
    } catch {
      setFailed(true);
    }
    reload();
  }

  const itemName = (listing: TradeListing) => localize(listing.item.name, locale);
  const itemLink = (listing: TradeListing): PageLink =>
    ({ kind: listing.item.kind, slug: listing.item.slug }) as PageLink;
  const itemArt = (listing: TradeListing) => ({
    id: listing.item.id,
    kind: listing.item.kind as EntityKind,
    ...(listing.item.icon ? { icon: listing.item.icon } : {}),
  });

  return (
    <div className="flex flex-col gap-5">
      <BoardRules
        title={fb("rulesTitle")}
        rules={[t("rules.cap"), t("rules.expires"), fb("rules.links"), t("rules.kind"), codes("rules.shown")]}
      />

      <Segmented
        legend={codes("kindLabel")}
        name={`${uid}-kind`}
        value={kind}
        onChange={(next) => setQuery({ ...query, kind: next })}
        options={TRADE_KINDS.map((each) => ({ value: each, label: t(`kinds.${each}`) }))}
        className="sm:max-w-[22rem]"
      />

      <section aria-labelledby={`${uid}-board`} className="flex flex-col gap-3">
        <LeafHeading
          id={`${uid}-board`}
          title={t(`kinds.${kind}`)}
          tone="neighbors"
          count={shown && !waiting ? shown.length : undefined}
          className="mb-0"
          action={
            <a href={`#${uid}-yours`} className="link inline-flex min-h-11 items-center font-bold">
              {t(`yours.${kind}`)}
            </a>
          }
        />
        <div className={cn("grid grid-cols-2 gap-2.5 sm:max-w-[30rem]", bare && "hidden")}>
          <label className="flex min-w-0 flex-col gap-1 text-fine font-bold">
            {fb("filterServer")}
            <Select value={query.server} onChange={(event) => setQuery({ ...query, server: event.target.value })}>
              <option value="">{fb("allServers")}</option>
              {FRIEND_SERVERS.map((server) => (
                <option key={server} value={server}>
                  {serverName(server)}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-fine font-bold">
            {t("filterItem")}
            <TextInput
              type="search"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              maxLength={40}
              autoComplete="off"
              placeholder={t("filterItemHint")}
            />
          </label>
        </div>

        {failed && <Notice tone="error">{t("removeFailed")}</Notice>}
        {(!loaded || (waiting && !shown)) && (
          <p role="status" className="text-small text-muted">
            {t("loading")}
          </p>
        )}
        {loaded && !listings && !waiting && (
          <div className="flex flex-col items-start gap-2">
            <p role="alert" className="text-small">
              {fb("unreachable")}
            </p>
            <Button variant="secondary" size="sm" className="min-h-11" onClick={reload}>
              {fb("retry")}
            </Button>
          </div>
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
                    setTyped("");
                    setQuery({ ...query, server: "", q: "" });
                  }}
                >
                  {fb("showAll")}
                </Button>
              ) : account.status === "signedOut" ? (
                <a rel="nofollow" href={signInHref(TRADE_PATH)} className={buttonClasses({ size: "compact" })}>
                  {fb("signIn")}
                </a>
              ) : (
                <a href={`#${uid}-yours`} className={buttonClasses({ size: "compact" })}>
                  {t("post")}
                </a>
              )
            }
          >
            {filtered ? t("emptyFiltered") : t("empty")}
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
              <li key={listing.id} className="panel flex min-w-0 flex-col gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <IconTile entity={itemArt(listing)} size="md" className="flex-none" />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-small leading-tight break-words">
                      <Link href={entityHref(itemLink(listing))} className="link">
                        {itemName(listing)}
                      </Link>{" "}
                      <span className="font-extrabold tabular-nums">×{listing.quantity}</span>
                    </h3>
                    <p className="text-fine font-bold tabular-nums">
                      {listing.price === null
                        ? t("noPrice")
                        : t("priceEach", { price: format.number(listing.price), coin })}
                    </p>
                  </div>
                  {mineIds.has(listing.id) && <Status kind="added">{fb("mine")}</Status>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {isServer(listing.server) && <Tag>{serverName(listing.server)}</Tag>}
                </div>
                {listing.note && <p className="text-small break-words">{listing.note}</p>}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                  <CopyCode code={listing.starCode} />
                  <span className="text-fine text-muted">{fb("posted", { date: day(listing.postedOn) })}</span>
                </div>
                {admin && (
                  <div>
                    <ConfirmButton
                      danger
                      label={fb("remove")}
                      confirmLabel={fb("removeYes")}
                      cancelLabel={fb("keep")}
                      onConfirm={() => act(() => editorApi.removeTradeListing(listing.id))}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {shown && loaded && shown.length >= loaded.limit && loaded.limit > 0 && (
          <p className="text-fine text-muted">{t("capped", { count: loaded.limit })}</p>
        )}
      </section>

      <section
        id={`${uid}-yours`}
        aria-labelledby={`${uid}-yours-title`}
        className="panel flex scroll-mt-[calc(var(--spacing-header)+1rem)] flex-col gap-3"
      >
        <h2 id={`${uid}-yours-title`}>{t(`yours.${kind}`)}</h2>
        {(account.status === "idle" || account.status === "loading") && (
          <p role="status" className="text-small text-muted">
            {fb("checking")}
          </p>
        )}
        {account.status === "unavailable" && <p className="text-small">{fb("unavailable")}</p>}
        {account.status === "signedOut" && (
          <div className="flex flex-col items-start gap-2.5">
            <p className="max-w-measure text-small">{codes("signInLead")}</p>
            <a rel="nofollow" href={signInHref(TRADE_PATH)} className={buttonClasses()}>
              {fb("signIn")}
            </a>
          </div>
        )}
        {userId && <ListingForm key={`${userId}:${kind}`} kind={kind} onSaved={reload} />}
        {userId && own && own.perKind > 0 && (
          <div>
            <h3 className="text-subhead">{t("used", { used: mine.length, max: own.perKind })}</h3>
            <ul className="mt-1 flex flex-col">
              {mine.map((listing) => (
                <li
                  key={listing.id}
                  className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 border-t border-line py-1.5 text-small first:border-t-0"
                >
                  <span className="min-w-0 font-bold break-words">
                    {itemName(listing)} ×{listing.quantity}
                  </span>
                  <span className="text-fine text-muted">{codes("expires", { date: day(listing.expiresOn) })}</span>
                  <span className="ml-auto">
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
          </div>
        )}
      </section>
    </div>
  );
}
