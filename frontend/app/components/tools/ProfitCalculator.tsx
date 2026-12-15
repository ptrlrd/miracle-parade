"use client";

import { useCallback, useId, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Plus, Star, X } from "lucide-react";
import {
  CopyLinkButton,
  QuantityStepper,
  roundButtonClasses,
  useAddressState,
} from "@/app/components/tools/calculator-parts";
import {
  Badge,
  IconTile,
  LeafHeading,
  Segmented,
  Tag,
  TextInput,
  UnknownSlip,
  buttonClasses,
  chipClasses,
} from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import {
  EMPTY_SALE,
  MARKET_BASE,
  MARKET_MAX,
  MARKET_MIN,
  MARKET_STEP,
  MAX_SALE_QTY,
  SELL_CATEGORIES,
  STAR_GRADES,
  addToSale,
  basePrice,
  bestSellers,
  clampMarket,
  matchNames,
  prepareNames,
  readSale,
  removeFromSale,
  sellCatalogOf,
  setSaleQty,
  setSaleStars,
  summarizeSale,
  writeSale,
  type PriceRange,
  type Sale,
  type SaleRow,
  type SellCategory,
  type Sellable,
  type Stars,
  unitPrice,
} from "@/lib/profit";

const PAGE = 12;
const TOP_PER_CATEGORY = 5;
const MARKET_PRESETS = [MARKET_MIN, MARKET_BASE, 150, MARKET_MAX];
const ADD_ANCHOR = "add-items";
const LIST_ANCHOR = "your-items";

type View = "all" | "best";

function artOf(item: Sellable) {
  return {
    id: item.key,
    kind: item.kind,
    ...(item.icon ? { icon: item.icon } : {}),
    ...(item.kind === "critter" ? { category: item.category } : {}),
  };
}

function PickRow({
  item,
  held,
  price,
  onAdd,
}: {
  item: Sellable;
  held: number;
  price: string | null;
  onAdd: () => void;
}) {
  const t = useTranslations("profit");
  return (
    <li className="flex min-h-14 items-center gap-2.5 rounded-ctl border-2 border-line bg-paper px-2.5 py-1.5">
      <IconTile entity={artOf(item)} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block leading-tight font-extrabold">{item.name}</span>
        <span className="flex flex-wrap items-center gap-x-1.5 text-fine text-muted">
          {t(`categories.${item.category}`)}
          <span aria-hidden>·</span>
          {price ?? <UnknownSlip>{t("noPrice")}</UnknownSlip>}
        </span>
      </span>
      {held > 0 && <Badge aria-label={t("inList", { count: held })}>×{held}</Badge>}
      <button
        type="button"
        onClick={onAdd}
        aria-label={t("addNamed", { name: item.name })}
        className={roundButtonClasses()}
      >
        <Plus aria-hidden className="size-4" strokeWidth={3} />
      </button>
    </li>
  );
}

export function ProfitCalculator({ items, currency }: { items: Sellable[]; currency: string | null }) {
  const t = useTranslations("profit");
  const format = useSiteFormatter();
  const uid = useId();
  const catalog = useMemo(() => sellCatalogOf(items), [items]);
  const read = useCallback((params: URLSearchParams) => readSale(params, catalog), [catalog]);
  const { value: sale, change, link } = useAddressState<Sale>(read, writeSale);

  const [view, setView] = useState<View>("all");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<SellCategory | null>(null);
  const [shown, setShown] = useState(PAGE);

  const coin = currency ?? t("dough");
  const money = (amount: number) => t("amount", { amount: format.number(amount), currency: coin });
  const summary = useMemo(() => summarizeSale(sale, catalog), [sale, catalog]);
  const index = useMemo(() => prepareNames(items), [items]);
  const offered = useMemo(
    () => SELL_CATEGORIES.filter((key) => items.some((item) => item.category === key)),
    [items],
  );
  const matches = useMemo(
    () => matchNames(index, query, (item) => category === null || item.category === category),
    [index, query, category],
  );
  const top = useMemo(() => bestSellers(items, TOP_PER_CATEGORY), [items]);
  const heldQty = (key: string) => sale.lines.find((line) => line.key === key)?.qty ?? 0;

  const rangeText = (range: PriceRange) =>
    range.high === undefined
      ? t("orMore", { price: money(range.low) })
      : t("about", { price: t("priceRange", { low: format.number(range.low), high: money(range.high) }) });

  const listPrice = (item: Sellable): string | null => {
    if (item.range) return rangeText(item.range);
    const low = unitPrice(item, 1, sale.market);
    if (low === undefined) return null;
    const best = item.starPrices
      ? unitPrice(item, item.starPrices.length as Stars, sale.market)
      : undefined;
    return best !== undefined && best !== low
      ? t("priceRange", { low: format.number(low), high: money(best) })
      : money(low);
  };
  const totalText = summary.range
    ? rangeText({
        low: summary.total + summary.range.low,
        ...(summary.range.high === undefined ? {} : { high: summary.total + summary.range.high }),
      })
    : money(summary.total);
  const pickRow = (item: Sellable) => (
    <PickRow
      key={item.key}
      item={item}
      held={heldQty(item.key)}
      price={listPrice(item)}
      onAdd={() => change((current) => addToSale(current, item.key))}
    />
  );

  const lineLabels = (name: string) => ({
    less: t("less", { name }),
    more: t("more", { name }),
    amount: t("quantity", { name }),
  });

  const saleRow = ({ line, item, unit, total, range }: SaleRow) => (
    <li key={line.key} className="rounded-ctl border-2 border-line bg-paper p-2.5">
      <div className="flex items-center gap-2.5">
        <IconTile entity={artOf(item)} size="sm" />
        <span className="min-w-0 flex-1">
          <Link href={item.href} className="link block leading-tight font-extrabold">
            {item.name}
          </Link>
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-fine text-muted">
            {item.range ? (
              t("each", { price: rangeText(item.range) })
            ) : unit === undefined ? (
              <UnknownSlip>{t("noPrice")}</UnknownSlip>
            ) : (
              t("each", { price: money(unit) })
            )}
            {item.market && (
              <Tag className="bg-tag-positive text-tag-positive-ink">
                {t("marketTag", { percent: sale.market })}
              </Tag>
            )}
            {item.category === "crop" && !item.market && <Tag wrap>{t("noMarket")}</Tag>}
          </span>
        </span>
        <button
          type="button"
          onClick={() => change((current) => removeFromSale(current, line.key))}
          aria-label={t("remove", { name: item.name })}
          className={roundButtonClasses()}
        >
          <X aria-hidden className="size-4" strokeWidth={3} />
        </button>
      </div>
      {item.starPrices && (
        <div
          role="group"
          aria-label={t("starsFor", { name: item.name })}
          className="mt-2 flex flex-wrap gap-1.5"
        >
          {STAR_GRADES.slice(0, item.starPrices.length).map((stars) => (
            <button
              key={stars}
              type="button"
              aria-pressed={line.stars === stars}
              onClick={() => change((current) => setSaleStars(current, line.key, stars))}
              className={chipClasses({ pressed: line.stars === stars, roomy: true })}
            >
              <span aria-hidden className="inline-flex">
                {Array.from({ length: stars }, (_, at) => (
                  <Star key={at} className="size-3.5 fill-current" strokeWidth={0} />
                ))}
              </span>
              <span className="sr-only">{t("stars", { count: stars })} </span>
              <span className="tabular-nums">{format.number(basePrice(item, stars) ?? 0)}</span>
            </button>
          ))}
        </div>
      )}
      <div className="mt-2 flex items-center justify-between gap-3">
        <QuantityStepper
          value={line.qty}
          max={MAX_SALE_QTY}
          onChange={(qty) => change((current) => setSaleQty(current, line.key, qty))}
          labels={lineLabels(item.name)}
        />
        <span className="min-w-0 text-right font-display text-lead font-extrabold tabular-nums">
          {range ? rangeText(range) : total === undefined ? <UnknownSlip /> : money(total)}
        </span>
      </div>
    </li>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start lg:gap-6">
      <div className="flex min-w-0 flex-col gap-4">
        <section className="panel flex flex-col gap-3" aria-labelledby={`${uid}-total`}>
          <div>
            <LeafHeading id={`${uid}-total`} title={t("total")} tone="gallery" className="mb-1" />
            <p
              aria-live="polite"
              className="font-display text-title leading-none font-extrabold tabular-nums"
            >
              {totalText}
            </p>
            <p className="mt-1 text-small text-muted">
              {t("pieces", { count: summary.pieces, kinds: summary.rows.length })}
            </p>
            {summary.rangePieces > 0 && <p className="mt-2 text-small text-muted">{t("dishNote")}</p>}
            {summary.unknownPieces > 0 && (
              <p className="mt-2 rounded-ctl bg-note px-3 py-2 text-small font-bold">
                {t("unknownNote", { count: summary.unknownPieces })}
              </p>
            )}
          </div>

          <div className="border-t-2 border-dashed border-line pt-3">
            <label htmlFor={`${uid}-market`} className="flex items-baseline justify-between gap-3">
              <span className="font-extrabold">{t("market")}</span>
              <output htmlFor={`${uid}-market`} className="font-display text-lead font-extrabold tabular-nums">
                {t("percent", { percent: sale.market })}
              </output>
            </label>
            <input
              id={`${uid}-market`}
              type="range"
              min={MARKET_MIN}
              max={MARKET_MAX}
              step={MARKET_STEP}
              value={sale.market}
              onChange={(event) => {
                const market = clampMarket(Number(event.target.value));
                change((current) => ({ ...current, market }));
              }}
              className="mt-1 h-10 w-full cursor-pointer accent-action"
            />
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("marketPresets")}>
              {MARKET_PRESETS.map((percent) => (
                <button
                  key={percent}
                  type="button"
                  aria-pressed={sale.market === percent}
                  onClick={() => change((current) => ({ ...current, market: percent }))}
                  className={chipClasses({ pressed: sale.market === percent, roomy: true })}
                >
                  {t("percent", { percent })}
                </button>
              ))}
            </div>
            <p className="mt-2 text-fine text-muted">{t("marketNote")}</p>
          </div>
        </section>

        <section
          id={LIST_ANCHOR}
          aria-labelledby={`${uid}-list`}
          className="flex scroll-mt-20 flex-col gap-2"
        >
          <div className="flex flex-wrap items-center gap-2">
            <LeafHeading
              id={`${uid}-list`}
              title={t("yourItems")}
              tone="gallery"
              className="mb-0 min-w-0 flex-1 basis-48"
            />
            {summary.rows.length > 0 && (
              <>
                <CopyLinkButton link={link} label={t("copyLink")} copiedLabel={t("copied")} className="min-h-10" />
                <button
                  type="button"
                  onClick={() => change((current) => ({ ...EMPTY_SALE, market: current.market }))}
                  className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "min-h-10")}
                >
                  {t("clear")}
                </button>
              </>
            )}
          </div>
          {summary.rows.length === 0 ? (
            <p className="rounded-ctl border-2 border-dashed border-rule-strong px-3 py-3 text-small text-muted">
              {t("empty")}{" "}
              <a href={`#${ADD_ANCHOR}`} className="link lg:hidden">
                {t("jumpToAdd")}
              </a>
            </p>
          ) : (
            <ul className="flex flex-col gap-2">{summary.rows.map(saleRow)}</ul>
          )}
        </section>
      </div>

      <section id={ADD_ANCHOR} aria-labelledby={`${uid}-add`} className="flex min-w-0 scroll-mt-20 flex-col gap-3">
        <LeafHeading id={`${uid}-add`} title={t("add")} tone="gallery" className="mb-0" />
        <Segmented<View>
          legend={t("view")}
          value={view}
          onChange={setView}
          options={(["all", "best"] as const).map((key) => ({ value: key, label: t(`views.${key}`) }))}
          className="sm:w-fit"
        />

        {view === "all" ? (
          <>
            <TextInput
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setShown(PAGE);
              }}
              placeholder={t("search")}
              aria-label={t("search")}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="search"
            />
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("category")}>
              <button
                type="button"
                aria-pressed={category === null}
                onClick={() => {
                  setCategory(null);
                  setShown(PAGE);
                }}
                className={chipClasses({ pressed: category === null, roomy: true })}
              >
                {t("allCategories")}
              </button>
              {offered.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={category === key}
                  onClick={() => {
                    setCategory(key);
                    setShown(PAGE);
                  }}
                  className={chipClasses({ pressed: category === key, roomy: true })}
                >
                  {t(`categories.${key}`)}
                </button>
              ))}
            </div>
            <p role="status" className="text-fine text-muted tabular-nums">
              {t("count", { count: matches.length })}
              {sale.market !== MARKET_BASE &&
                (category === null || category === "crop") &&
                ` · ${t("listAtRate", { percent: sale.market })}`}
            </p>
            {matches.length === 0 ? (
              category === null ? (
                <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("noMatch")}</p>
              ) : (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-ctl bg-note px-3.5 py-2.5">
                  <p className="min-w-0 flex-1 font-bold">
                    {t("noMatchIn", { category: t(`categories.${category}`) })}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCategory(null);
                      setShown(PAGE);
                    }}
                    className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "min-h-11")}
                  >
                    {t("searchAll")}
                  </button>
                </div>
              )
            ) : (
              <ul className="flex flex-col gap-1.5">{matches.slice(0, shown).map(pickRow)}</ul>
            )}
            {matches.length > shown && (
              <button
                type="button"
                onClick={() => setShown((count) => count + PAGE * 2)}
                className={cn(chipClasses({ roomy: true }), "self-start")}
              >
                {t("showMore", { count: matches.length - shown })}
              </button>
            )}
          </>
        ) : top.length === 0 ? (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("noMatch")}</p>
        ) : (
          <>
            <p className="text-fine text-muted">{t("bestNote")}</p>
            {top.map((group) => (
              <section key={group.category} className="panel">
                <h3 className="font-display text-lead font-extrabold">
                  {t(`categories.${group.category}`)}
                </h3>
                <ol className="mt-2 flex flex-col gap-1.5">{group.items.map(pickRow)}</ol>
              </section>
            ))}
          </>
        )}
        {summary.rows.length > 0 && (
          <p className="sticky bottom-[calc(var(--spacing-tabbar)+env(safe-area-inset-bottom)+1.75rem)] z-20 mr-16 flex min-h-14 items-center gap-2 rounded-full border-2 border-line-strong bg-paper py-1.5 pr-1.5 pl-4 shadow-[0_3px_0_var(--edge)] lg:hidden">
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="truncate font-display text-lead font-extrabold tabular-nums">
                {totalText}
              </span>
              <span className="truncate text-fine text-muted">
                {t("pieces", { count: summary.pieces, kinds: summary.rows.length })}
              </span>
            </span>
            <a
              href={`#${LIST_ANCHOR}`}
              className={cn(buttonClasses({ size: "sm" }), "min-h-11 flex-none")}
            >
              {t("yourItems")}
            </a>
          </p>
        )}
      </section>
    </div>
  );
}
