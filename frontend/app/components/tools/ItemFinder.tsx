"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { ChevronDown } from "lucide-react";
import { IconTile, Tag, TextInput, buttonClasses, chipClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import {
  loadFinderIndex,
  mostUsedMaterials,
  orderedFacts,
  prepareFinder,
  searchFinder,
  type FinderFact,
  type FinderItem,
} from "@/lib/item-finder";

const RESULTS = 12;
const FACTS_AT_FIRST = 8;
const SUGGESTIONS = 8;
const QUERY_PARAM = "q";

type Load =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; items: FinderItem[] };

function queryInAddress(): string {
  return new URLSearchParams(window.location.search).get(QUERY_PARAM) ?? "";
}

function keepInAddress(query: string): void {
  const url = new URL(window.location.href);
  if (query.trim()) url.searchParams.set(QUERY_PARAM, query.trim());
  else url.searchParams.delete(QUERY_PARAM);
  window.history.replaceState(window.history.state, "", url);
}

function Fact({ fact, onFind }: { fact: FinderFact; onFind: (name: string) => void }) {
  const t = useTranslations("itemFinder");
  const format = useSiteFormatter();
  const isNote = fact.type === "note";
  return (
    <li className="border-b-2 border-dashed border-line py-2 first:pt-0 last:border-b-0 last:pb-0">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <Tag wrap>{isNote ? fact.label : t(`types.${fact.type}`)}</Tag>
        {isNote ? (
          <span className="min-w-0">{fact.detail}</span>
        ) : (
          <span className="min-w-0">
            {fact.href ? (
              <Link href={fact.href} className="link font-bold">
                {fact.label}
              </Link>
            ) : (
              <span className="font-bold">{fact.label}</span>
            )}
            {fact.qty !== undefined && (
              <span className="ml-1.5 whitespace-nowrap text-muted tabular-nums">
                ×{format.number(fact.qty)}
              </span>
            )}
          </span>
        )}
      </div>
      {!isNote && fact.detail && <p className="mt-0.5 text-small text-muted">{fact.detail}</p>}
      {fact.parts && (
        <ul aria-label={t("materials")} className="mt-1.5 flex flex-wrap gap-1.5">
          {fact.parts.map((part) => (
            <li key={part.key}>
              <button
                type="button"
                onClick={() => onFind(part.name)}
                aria-label={t("find", { name: part.name })}
                className={chipClasses({ roomy: true })}
              >
                {part.name}
                <span className="tabular-nums opacity-80">×{format.number(part.qty)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function FactGroup({
  title,
  empty,
  facts,
  onFind,
}: {
  title: string;
  empty: string;
  facts: FinderFact[];
  onFind: (name: string) => void;
}) {
  const t = useTranslations("itemFinder");
  const [all, setAll] = useState(false);
  const ordered = useMemo(() => orderedFacts(facts), [facts]);
  const shown = all ? ordered : ordered.slice(0, FACTS_AT_FIRST);
  return (
    <section className="min-w-0">
      <h3 className="flex items-baseline gap-2 font-display text-lead font-extrabold">
        {title}
        {facts.length > 0 && (
          <span className="text-fine font-bold text-muted tabular-nums">{facts.length}</span>
        )}
      </h3>
      {facts.length === 0 ? (
        <p className="mt-1 text-small text-muted">{empty}</p>
      ) : (
        <ul className="mt-1.5">
          {shown.map((fact, at) => (
            <Fact key={at} fact={fact} onFind={onFind} />
          ))}
        </ul>
      )}
      {shown.length < ordered.length && (
        <button type="button" onClick={() => setAll(true)} className={cn(chipClasses({ roomy: true }), "mt-2")}>
          {t("showMore", { count: ordered.length - shown.length })}
        </button>
      )}
    </section>
  );
}

function Result({
  item,
  open,
  onToggle,
  onFind,
}: {
  item: FinderItem;
  open: boolean;
  onToggle: () => void;
  onFind: (name: string) => void;
}) {
  const t = useTranslations();
  const uid = useId();
  const art = item.kind
    ? { id: item.key, kind: item.kind, icon: item.icon, category: item.category }
    : undefined;
  return (
    <li className="rounded-ctl border-2 border-line bg-paper">
      <h2 className="text-base">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${uid}-facts`}
          onClick={onToggle}
          className="flex min-h-14 w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left"
        >
          <IconTile entity={art} size="sm" />
          <span className="min-w-0 flex-1">
            <span className="block font-display text-lead leading-tight font-extrabold">
              {item.name}
            </span>
            <span className="block text-fine text-muted">
              {item.kind ? t(`kinds.${item.kind}`) : t("itemFinder.plain")}
              {" · "}
              {t("itemFinder.sourceCount", { count: item.sources.length })}
              {" · "}
              {t("itemFinder.useCount", { count: item.uses.length })}
            </span>
          </span>
          <ChevronDown
            aria-hidden
            className={cn("size-5 flex-none transition-transform duration-150", open && "rotate-180")}
            strokeWidth={2.6}
          />
        </button>
      </h2>
      {open && (
        <div id={`${uid}-facts`} className="flex flex-col gap-4 border-t-2 border-line px-3 py-3">
          <div className="grid gap-4 sm:grid-cols-2 sm:gap-6">
            <FactGroup
              title={t("itemFinder.sources")}
              empty={t("itemFinder.noSources")}
              facts={item.sources}
              onFind={onFind}
            />
            <FactGroup
              title={t("itemFinder.uses")}
              empty={t("itemFinder.noUses")}
              facts={item.uses}
              onFind={onFind}
            />
          </div>
          {item.href && (
            <p className="text-small">
              <Link href={item.href} className="link font-bold">
                {t("itemFinder.openPage", { name: item.name })}
              </Link>
            </p>
          )}
        </div>
      )}
    </li>
  );
}

export function ItemFinder() {
  const t = useTranslations("itemFinder");
  const locale = useLocale();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [toggled, setToggled] = useState<{ query: string; key: string | null } | null>(null);

  useEffect(() => {
    let current = true;
    loadFinderIndex(locale).then(
      (items) => {
        if (!current) return;
        setLoad({ status: "ready", items });
        setQuery((typed) => typed || queryInAddress());
      },
      () => {
        if (current) setLoad({ status: "failed" });
      },
    );
    return () => {
      current = false;
    };
  }, [locale, attempt]);

  const items = load.status === "ready" ? load.items : null;
  const index = useMemo(() => (items ? prepareFinder(items) : []), [items]);
  const suggestions = useMemo(() => (items ? mostUsedMaterials(items, SUGGESTIONS) : []), [items]);
  const results = useMemo(() => searchFinder(index, query, RESULTS), [index, query]);
  const openKey = toggled && toggled.query === query ? toggled.key : (results[0]?.key ?? null);

  const find = useCallback((name: string) => {
    setQuery(name);
    keepInAddress(name);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <TextInput
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            keepInAddress(event.target.value);
          }}
          placeholder={t("search")}
          aria-label={t("search")}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          className="sm:max-w-96"
        />
        <span role="status" className="text-fine text-muted tabular-nums">
          {load.status === "loading" && t("loading")}
          {items && query.trim() && t("count", { count: results.length })}
        </span>
      </div>

      {load.status === "failed" && (
        <div className="flex flex-wrap items-center gap-3 rounded-ctl bg-note px-3.5 py-2.5">
          <p className="min-w-0 flex-1 font-bold">{t("failed")}</p>
          <button
            type="button"
            onClick={() => {
              setLoad({ status: "loading" });
              setAttempt((count) => count + 1);
            }}
            className={buttonClasses({ variant: "secondary", size: "sm" })}
          >
            {t("retry")}
          </button>
        </div>
      )}

      {items && !query.trim() && suggestions.length > 0 && (
        <section className="panel">
          <h2 className="font-display text-lead font-extrabold">{t("tryThese")}</h2>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {suggestions.map((item) => (
              <li key={item.key}>
                <button
                  type="button"
                  onClick={() => find(item.name)}
                  className={chipClasses({ roomy: true })}
                >
                  {item.name}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {items && query.trim() && results.length === 0 && (
        <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("noMatch", { query: query.trim() })}</p>
      )}

      {results.length > 0 && (
        <ul className="flex flex-col gap-2">
          {results.map((item) => (
            <Result
              key={item.key}
              item={item}
              open={openKey === item.key}
              onToggle={() =>
                setToggled({ query, key: openKey === item.key ? null : item.key })
              }
              onFind={find}
            />
          ))}
        </ul>
      )}

      <p className="max-w-measure text-fine text-muted">{t("note")}</p>
    </div>
  );
}
