"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { FoundItem } from "@/app/api/found/route";
import { useFoundMap, type FoundMap } from "@/app/components/found/found-store";
import { DATABASE_NAV } from "@/app/components/shell/nav";
import { IconTile, TextInput } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import type { SectionCounts } from "@/lib/api";
import { SEGMENT_KINDS, UNTRACKED_SEGMENTS, type RouteSegment } from "@/lib/entity-links";
import { Bar, percent } from "./CollectionProgress";

const SECTIONS = DATABASE_NAV.filter(
  (section) => !UNTRACKED_SEGMENTS.includes(section.key),
);
const COLLECTED_KINDS = new Set(SECTIONS.flatMap((section) => SEGMENT_KINDS[section.key]));
const CHUNK = 60;
const FILTER_FROM = 13;

export function collectedIds(found: FoundMap): string[] {
  return Object.keys(found)
    .filter((id) => COLLECTED_KINDS.has(found[id]))
    .sort();
}

type Loaded = { items: FoundItem[] } | null;

function FoundGrid({
  items,
  browse,
}: {
  items: FoundItem[];
  browse: { href: string; label: string };
}) {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const [count, setCount] = useState(CHUNK);
  const needle = query.trim().toLowerCase();
  const list = needle
    ? items.filter((item) => item.name.toLowerCase().includes(needle))
    : items;
  return (
    <div className="flex flex-col gap-3 pt-1 pb-2">
      {items.length >= FILTER_FROM && (
        <TextInput
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setCount(CHUNK);
          }}
          placeholder={t("account.collectionFilter")}
          aria-label={t("account.collectionFilter")}
          className="max-w-72"
        />
      )}
      {list.length === 0 ? (
        <p className="text-small text-muted">
          {needle
            ? t("account.collectionNoMatch")
            : t("account.collectionEmpty")}
        </p>
      ) : (
        <ul className="grid grid-cols-4 gap-x-2 gap-y-3 sm:grid-cols-6 lg:grid-cols-9">
          {list.slice(0, count).map((item) => (
            <li key={item.id} className="min-w-0">
              <Link
                href={item.href}
                className="group/found block rounded-ctl text-center text-micro leading-[1.15] font-bold text-ink"
              >
                <IconTile entity={item.art} size="fill" className="mb-1" />
                <span className="line-clamp-2 break-words group-hover/found:underline">
                  {item.name}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="flex flex-wrap gap-x-5 gap-y-1 text-fine">
        {list.length > count && (
          <button
            type="button"
            onClick={() => setCount(count + CHUNK * 2)}
            className="link cursor-pointer font-extrabold"
          >
            {t("data.showMore", { count: list.length - count })}
          </button>
        )}
        <Link href={browse.href} className="link">
          {browse.label}
        </Link>
      </p>
    </div>
  );
}

export function CollectionList({ totals }: { totals: SectionCounts }) {
  const t = useTranslations();
  const uid = useId();
  const locale = useLocale();
  const found = useFoundMap();
  const ids = useMemo(() => collectedIds(found), [found]);
  const [loaded, setLoaded] = useState<Loaded>(null);
  const [open, setOpen] = useState<RouteSegment | null>(null);

  useEffect(() => {
    if (ids.length === 0) return;
    const stop = new AbortController();
    fetch("/api/found", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ids, lang: locale }),
      signal: stop.signal,
    })
      .then((response) =>
        response.ok ? (response.json() as Promise<FoundItem[]>) : [],
      )
      .then((items) => setLoaded({ items }))
      .catch(() => {});
    return () => stop.abort();
  }, [ids, locale]);

  const rows = useMemo(() => {
    const kinds = Object.values(found);
    const items = (loaded?.items ?? []).filter((item) => item.id in found);
    return SECTIONS.map((section) => {
      const total = totals[section.key] ?? 0;
      const marked = kinds.filter((kind) =>
        SEGMENT_KINDS[section.key].includes(kind),
      ).length;
      return {
        ...section,
        total,
        found: total > 0 ? Math.min(marked, total) : marked,
        items: items
          .filter((item) => SEGMENT_KINDS[section.key].includes(item.kind))
          .sort((a, b) => a.name.localeCompare(b.name, locale)),
      };
    });
  }, [found, loaded, totals, locale]);
  const overall = rows.reduce(
    (sum, row) => ({
      found: sum.found + row.found,
      total: sum.total + row.total,
    }),
    { found: 0, total: 0 },
  );
  const waiting = ids.length > 0 && loaded === null;

  return (
    <section
      aria-labelledby={`${uid}-title`}
      className="flex w-full flex-col gap-3"
    >
      <div className="max-w-measure">
        <h2 id={`${uid}-title`}>{t("account.progressTitle")}</h2>
        <p className="mt-1 text-small text-muted">
          {t("account.collectionLead")}
        </p>
      </div>

      <div className="panel max-w-measure">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-display text-lead font-extrabold">
            {t("account.progressOverall")}
          </p>
          <p className="font-display text-headline font-extrabold tabular-nums">
            {overall.total > 0
              ? t("account.progressCount", {
                  found: overall.found,
                  total: overall.total,
                })
              : t("account.progressFound", { found: overall.found })}
          </p>
        </div>
        {overall.total > 0 && (
          <div className="mt-2 flex items-center gap-3">
            <Bar
              found={overall.found}
              total={overall.total}
              label={t("account.progressOverall")}
            />
            <span className="w-11 flex-none text-right text-small font-extrabold tabular-nums">
              {t("account.progressPercent", {
                percent: percent(overall.found, overall.total),
              })}
            </span>
          </div>
        )}
      </div>

      <ul className="flex flex-col">
        {rows.map((row) => {
          const shown = open === row.key;
          return (
            <li
              key={row.key}
              className="border-b border-line py-2.5 last:border-b-0"
            >
              <button
                type="button"
                aria-expanded={shown}
                aria-controls={`${uid}-${row.key}`}
                onClick={() => setOpen(shown ? null : row.key)}
                className="flex w-full max-w-measure cursor-pointer flex-col gap-1.5 text-left"
              >
                <span className="flex w-full items-center gap-2.5">
                  <span className="min-w-0 font-display text-lead font-extrabold">
                    {t(`nav.${row.key}`)}
                  </span>
                  <span className="text-fine font-extrabold text-(--c-link)">
                    {shown
                      ? t("account.collectionHide")
                      : t("account.collectionShow")}
                  </span>
                  <span className="ml-auto flex-none text-small font-bold tabular-nums">
                    {row.total > 0
                      ? t("account.progressCount", {
                          found: row.found,
                          total: row.total,
                        })
                      : t("account.progressFound", { found: row.found })}
                  </span>
                </span>
                {row.total > 0 && (
                  <span className="flex w-full items-center gap-3">
                    <Bar
                      found={row.found}
                      total={row.total}
                      label={t(`nav.${row.key}`)}
                    />
                    <span className="w-11 flex-none text-right text-fine font-bold text-muted tabular-nums">
                      {t("account.progressPercent", {
                        percent: percent(row.found, row.total),
                      })}
                    </span>
                  </span>
                )}
              </button>
              {shown && (
                <div id={`${uid}-${row.key}`} className="mt-2">
                  {waiting ? (
                    <p className="text-small text-muted">
                      {t("account.collectionLoading")}
                    </p>
                  ) : (
                    <FoundGrid
                      key={row.key}
                      items={row.items}
                      browse={{
                        href: row.href,
                        label: t("account.collectionBrowse", {
                          section: t(`nav.${row.key}`),
                        }),
                      }}
                    />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
