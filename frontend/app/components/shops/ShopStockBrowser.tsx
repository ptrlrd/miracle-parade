"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button, Segmented, Select } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { HTML_LANG } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { inputClasses } from "@/app/components/ui/Field";

export interface StockItem {
  key: string;
  shelf: string;
  name: string;
  href?: string;
  icon?: string;
  price: number | null;
  currency: string;
  level: number | null;
  temporary: boolean;
}

export interface StockShelf {
  id: string;
  title: string;
  count: number;
  range: string;
}

type Sort = "shelf" | "low" | "high" | "name";
type View = "grid" | "list";

const PAGE = 48;

export function ShopStockBrowser({
  items,
  shelves,
  currencies,
}: {
  items: StockItem[];
  shelves: StockShelf[];
  currencies: string[];
}) {
  const t = useTranslations("shopStock");
  const lang = HTML_LANG[useLocale()];
  const id = useId();
  const top = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [shelf, setShelf] = useState("");
  const [currency, setCurrency] = useState("");
  const [limited, setLimited] = useState(false);
  const [sort, setSort] = useState<Sort>("shelf");
  const [view, setView] = useState<View>("grid");
  const [limit, setLimit] = useState(PAGE);
  const number = useMemo(() => new Intl.NumberFormat(lang), [lang]);

  useEffect(() => {
    const open = () => {
      const target = decodeURIComponent(window.location.hash.slice(1));
      if (!target || !shelves.some((entry) => entry.id === target)) return;
      setShelf(target);
      setLimit(PAGE);
      requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [shelves]);

  const ordered = useMemo(() => {
    if (sort === "shelf") return items;
    const collator = new Intl.Collator(lang);
    const copy = [...items];
    if (sort === "name") return copy.sort((a, b) => collator.compare(a.name, b.name));
    const direction = sort === "low" ? 1 : -1;
    return copy.sort((a, b) => direction * ((a.price ?? Infinity) - (b.price ?? Infinity)) || collator.compare(a.name, b.name));
  }, [items, sort, lang]);

  const needle = query.trim().toLocaleLowerCase(lang);
  const matches = useMemo(
    () =>
      ordered.filter(
        (item) =>
          (!shelf || item.shelf === shelf) &&
          (!currency || item.currency === currency) &&
          (!limited || item.temporary) &&
          (!needle || item.name.toLocaleLowerCase(lang).includes(needle)),
      ),
    [ordered, shelf, currency, limited, needle, lang],
  );
  const shown = useMemo(() => new Set(matches.slice(0, limit).map((item) => item.key)), [matches, limit]);
  const filtered = shelf !== "" || currency !== "" || limited || needle !== "";
  const firstOfShelf = useMemo(() => {
    const first = new Map<string, string>();
    for (const item of items) if (!first.has(item.shelf)) first.set(item.shelf, item.key);
    return new Map([...first].map(([shelfId, key]) => [key, shelfId]));
  }, [items]);

  const reset = () => {
    setQuery("");
    setShelf("");
    setCurrency("");
    setLimited(false);
    setLimit(PAGE);
  };
  const change = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setLimit(PAGE);
  };
  const price = (item: StockItem) =>
    item.price === null ? "" : `${number.format(item.price)}${currencies.length > 1 ? ` ${item.currency}` : ""}`;
  const unit = currencies.length === 1 ? currencies[0] : "";
  const remaining = matches.length - shown.size;

  return (
    <div ref={top} className="flex scroll-mt-24 flex-col gap-4 lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-x-7">

      <div className="flex min-w-0 flex-col gap-2.5 lg:col-start-2 lg:row-start-1">
          <label className="relative block">
            <span className="sr-only">{t("searchLabel")}</span>
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={query}
              onChange={(event) => change(setQuery)(event.target.value)}
              placeholder={t("searchPlaceholder")}
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="search"
              className={cn(inputClasses(), "pl-11")}
            />
          </label>
          <div className="flex flex-wrap items-end gap-2.5">
            <label className="flex min-w-0 flex-[1_1_9rem] flex-col gap-1 sm:min-w-[10rem] sm:flex-1 lg:hidden">
              <span className="text-fine font-bold text-muted">{t("shelfLabel")}</span>
              <Select value={shelf} onChange={(event) => change(setShelf)(event.target.value)} className="w-full">
                <option value="">
                  {t("allShelves")} ({items.length})
                </option>
                {shelves.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.title} ({entry.count})
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex min-w-0 flex-[1_1_9rem] flex-col gap-1 sm:min-w-[10rem] sm:flex-none">
              <span className="text-fine font-bold text-muted">{t("sortLabel")}</span>
              <Select value={sort} onChange={(event) => change(setSort)(event.target.value as Sort)} className="w-full">
                <option value="shelf">{t("sortShelf")}</option>
                <option value="low">{t("sortLow")}</option>
                <option value="high">{t("sortHigh")}</option>
                <option value="name">{t("sortName")}</option>
              </Select>
            </label>
            {currencies.length > 1 && (
              <label className="flex min-w-[10rem] flex-1 flex-col gap-1 sm:flex-none">
                <span className="text-fine font-bold text-muted">{t("currencyLabel")}</span>
                <Select value={currency} onChange={(event) => change(setCurrency)(event.target.value)} className="w-full">
                  <option value="">{t("allCurrencies")}</option>
                  {currencies.map((each) => (
                    <option key={each} value={each}>
                      {each}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {items.some((item) => item.temporary) && (
              <button
                type="button"
                aria-pressed={limited}
                onClick={() => change(setLimited)(!limited)}
                className={cn(
                  "inline-flex min-h-11 cursor-pointer items-center rounded-ctl px-3.5 text-small font-bold transition-colors duration-150",
                  limited ? "bg-pick text-pick-ink" : "bg-chip text-ink hover:bg-peach",
                )}
              >
                {t("limitedOnly")}
              </button>
            )}
            <Segmented
              legend={t("viewLabel")}
              name={`${id}-view`}
              className="ml-auto"
              options={[
                { value: "grid" as const, label: t("viewGrid") },
                { value: "list" as const, label: t("viewList") },
              ]}
              value={view}
              onChange={setView}
            />
          </div>
      </div>
      <nav aria-label={t("jump")} className="hidden lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:block">
        <div className="sticky top-[calc(var(--spacing-header)+7rem)] max-h-[calc(100svh-var(--spacing-header)-9rem)] overflow-y-auto pr-1">
          <h3 className="mb-1 text-small font-bold text-muted">{t("shelfLabel")}</h3>
          <ul>
            {[{ id: "", title: t("allShelves"), count: items.length, range: "" }, ...shelves].map((entry) => (
              <li key={entry.id || "all"}>
                <button
                  type="button"
                  aria-pressed={shelf === entry.id}
                  onClick={() => change(setShelf)(entry.id)}
                  className={cn(
                    "flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-ctl px-2.5 py-1 text-left text-small transition-colors duration-150",
                    shelf === entry.id ? "bg-pick font-bold text-pick-ink" : "hover:bg-peach",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block font-bold">{entry.title}</span>
                    {entry.range && (
                      <span className={cn("block text-fine", shelf === entry.id ? "text-pick-ink" : "text-muted")}>
                        {entry.range}
                      </span>
                    )}
                  </span>
                  <span className="tabular-nums">{entry.count}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </nav>
      <div className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-start-2">
        <p role="status" className="flex flex-wrap items-center gap-x-3 text-small font-semibold text-muted">
          <span>{t("results", { shown: number.format(matches.length), total: number.format(items.length) })}</span>
          {unit && <span>{t("pricesIn", { currency: unit })}</span>}
          {filtered && (
            <button type="button" onClick={reset} className="link inline-flex min-h-11 cursor-pointer items-center">
              {t("clear")}
            </button>
          )}
        </p>

        {matches.length === 0 && <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("noMatches")}</p>}

        <ul
          className={cn(
            view === "grid"
              ? "grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 xl:grid-cols-4"
              : "border-t-2 border-ink",
          )}
        >
          {ordered.map((item) => {
            const anchor = firstOfShelf.get(item.key);
            return (
              <li
                key={item.key}
                id={anchor}
                hidden={!shown.has(item.key)}
                className={cn(
                  "min-w-0 scroll-mt-24",
                  view === "grid"
                    ? "flex flex-col items-center border-b-4 border-peach pb-3 text-center"
                    : "flex items-center gap-3 border-b border-line py-2",
                )}
              >
                {item.icon && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.icon}
                    alt=""
                    width={64}
                    height={64}
                    loading="lazy"
                    decoding="async"
                    className={cn("flex-none object-contain", view === "grid" ? "size-16" : "size-10")}
                  />
                )}
                <span className={cn("min-w-0", view === "grid" ? "mt-1.5 w-full" : "flex-1")}>
                  {item.href ? (
                    <Link href={item.href} className={cn("block font-bold text-ink no-underline [overflow-wrap:anywhere] hover:underline", view === "grid" && "line-clamp-2 min-h-[2.8em] leading-snug")}>
                      {item.name}
                    </Link>
                  ) : (
                    <span className={cn("block font-bold [overflow-wrap:anywhere]", view === "grid" && "line-clamp-2 min-h-[2.8em] leading-snug")}>{item.name}</span>
                  )}
                  <span className="block text-fine text-muted">
                    {item.temporary ? t("limitedTag") : item.level !== null && item.level > 1 ? t("fromLevel", { level: item.level }) : "\u00a0"}
                  </span>
                </span>
                <span className="flex-none font-display text-lead font-extrabold tabular-nums">{price(item)}</span>
              </li>
            );
          })}
        </ul>

        {remaining > 0 && (
          <Button variant="secondary" onClick={() => setLimit((now) => now + PAGE)} className="self-center">
            {t("showMore", { count: Math.min(PAGE, remaining) })}
          </Button>
        )}
      </div>
    </div>
  );
}
