import { labelSkinResults } from "@/lib/tool-skins";
import { Suspense } from "react";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import type { Metadata } from "next";
import { tableHref } from "@/lib/table-href";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { Search } from "lucide-react";
import { ArtMark } from "@/app/components/icons/ArtMark";
import { SourceLine } from "@/app/components/search/SourceLine";
import { SectionArt } from "@/app/components/shell/SectionArt";
import { Badge, Button, IconTile, LeafHeading } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { search, searchData, type DataHit } from "@/lib/api";
import { KIND_SEGMENT, kindHref } from "@/lib/entity-links";
import { itemNumber, plainQuery } from "@/lib/search-index";
import { sitePages } from "@/lib/site-pages";
import { searchSitePages, type SitePage } from "@/lib/site-search";

const MAX_QUERY = 80;
const PER_GROUP = 20;
const PAGE_HITS = 8;

type Props = { searchParams: Promise<{ q?: string | string[] }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t("nav.search"), robots: { index: false, follow: true } };
}

function queryOf(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : (value ?? "")).trim().slice(0, MAX_QUERY);
}

function SearchForm({ query, label, submit }: { query: string; label: string; submit: string }) {
  return (
    <form role="search" method="get" className="mt-4 flex max-w-xl gap-2">
      <label className="relative min-w-0 flex-1">
        <span className="sr-only">{label}</span>
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
          strokeWidth={2.4}
        />
        <input
          type="search"
          name="q"
          defaultValue={query}
          maxLength={MAX_QUERY}
          enterKeyHint="search"
          autoComplete="off"
          className="h-11 w-full min-w-0 rounded-ctl border-2 border-line bg-paper pr-4 pl-10 text-base text-ink transition-colors duration-150 placeholder:text-muted hover:border-line-strong"
        />
      </label>
      <Button type="submit">{submit}</Button>
    </form>
  );
}

function dataTables(hits: DataHit[]): { key: string; title: string; hits: DataHit[] }[] {
  const tables = new Map<string, { key: string; title: string; hits: DataHit[] }>();
  for (const hit of hits) {
    const [title] = hit.description.split(" · ");
    const known = tables.get(hit.key) ?? { key: hit.key, title: title || hit.key, hits: [] };
    known.hits.push(hit);
    tables.set(hit.key, known);
  }
  return [...tables.values()];
}

function PageHits({ pages, title, tool, page }: { pages: SitePage[]; title: string; tool: string; page: string }) {
  if (pages.length === 0) return null;
  return (
    <section aria-labelledby="search-pages" className="mt-8">
      <LeafHeading id="search-pages" title={title} tone="action" variant="article" count={pages.length} />
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {pages.map((hit) => (
          <li key={hit.href} className="min-w-0">
            <Link
              href={hit.href}
              className="flex h-full min-h-14 items-center gap-3 rounded-ctl bg-panel p-2 pr-3 text-ink transition-colors duration-150 hover:bg-panel-edge"
            >
              <ArtMark name={hit.art} className="size-10 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block leading-tight font-extrabold break-words">{hit.title}</span>
                {hit.description && <span className="mt-0.5 line-clamp-2 text-fine text-muted">{hit.description}</span>}
              </span>
              <Badge className="shrink-0 bg-paper text-muted">{hit.tool ? tool : page}</Badge>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Results({ searchParams }: Props) {
  const query = queryOf((await searchParams).q);
  const [t, locale] = await Promise.all([getTranslations(), getLocale() as Promise<Locale>]);
  const form = <SearchForm query={query} label={t("nav.search")} submit={t("shell.searchSubmit")} />;
  if (!query) {
    return (
      <>
        {form}
        <p className="mt-6 text-muted">{t("shell.searchPageEmpty")}</p>
      </>
    );
  }
  const [groups, data, messages] = await Promise.all([
    search(query, locale, { perGroup: PER_GROUP })
      .then((found) => labelSkinResults(found, locale))
      .catch(() => null),
    searchData(query, locale).catch(() => [] as DataHit[]),
    getMessages(),
  ]);
  const matchedPages = searchSitePages(sitePages(messages), query, PAGE_HITS);
  const pageHits = (
    <PageHits
      pages={matchedPages}
      title={t("shell.searchPages")}
      tool={t("shell.searchToolBadge")}
      page={t("shell.searchPageBadge")}
    />
  );
  if (!groups) {
    return (
      <>
        {form}
        <p role="alert" className="mt-6 font-bold">
          {t("shell.searchError")}
        </p>
        {pageHits}
      </>
    );
  }
  const tables = dataTables(data);
  const shownQuery = plainQuery(query) || query;
  const total = groups.reduce((sum, group) => sum + group.results.length, 0) + data.length + matchedPages.length;
  return (
    <>
      {form}
      <p aria-live="polite" className="mt-3 text-small text-muted [overflow-wrap:anywhere]">
        {t("shell.searchPageCount", { count: total, query: shownQuery })}
      </p>
      {total === 0 && (
        <div className="mt-6 rounded-ctl bg-note px-3.5 py-3 [overflow-wrap:anywhere]">
          <p className="font-bold">
            {t("shell.searchNoResults")} “{shownQuery}”
          </p>
          <p className="mt-1 text-small">{t("shell.searchNoResultsHint")}</p>
          <Link href="/gallery?type=wild" className="link inline-flex min-h-11 items-center text-small font-bold">
            {t("where.browseAll")}
          </Link>
        </div>
      )}
      {pageHits}
      {groups.map((group) => (
        <section key={group.kind} aria-labelledby={`search-${group.kind}`} className="mt-8">
          <LeafHeading
            id={`search-${group.kind}`}
            title={t(`kindsPlural.${group.kind}`)}
            tone={KIND_SEGMENT[group.kind]}
            variant="article"
            count={group.results.length}
          />
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {group.results.map((result) => (
              <li key={result.id} className="min-w-0">
                <Link
                  href={result.href}
                  className="flex h-full min-h-14 items-center gap-3 rounded-ctl bg-panel p-2 pr-3 text-ink transition-colors duration-150 hover:bg-panel-edge"
                >
                  <IconTile entity={result.art} size="md" label={result.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block leading-tight font-extrabold break-words">{result.name}</span>
                    {result.matchedBy && (
                      <span className="block text-fine font-bold tabular-nums text-muted">
                        {result.matchedBy === "id"
                          ? t("shell.searchMatchId", { value: itemNumber(result.id) ?? "" })
                          : t("shell.searchMatchNo", { value: result.catalogNo })}
                      </span>
                    )}
                    <SourceLine result={result} className="block text-fine font-bold text-muted" />
                    {result.description && (
                      <span className="mt-0.5 line-clamp-2 text-fine text-muted">{result.description}</span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {group.results.length >= PER_GROUP && (
            <Link
              href={`${kindHref(group.kind)}?q=${encodeURIComponent(query)}`}
              className="link mt-2 inline-flex min-h-11 max-w-full items-center [overflow-wrap:anywhere]"
            >
              {t("shell.searchMoreIn", { section: t(`kindsPlural.${group.kind}`), query })}
            </Link>
          )}
        </section>
      ))}
      {tables.length > 0 && (
        <section aria-labelledby="search-data" className="mt-8">
          <LeafHeading id="search-data" title={t("shell.searchFacts")} tone="items" variant="article" count={data.length} />
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {tables.map((table) => (
              <li key={table.key} className="min-w-0">
                <Link
                  href={table.hits.every((hit) => hit.href === table.hits[0].href) ? table.hits[0].href : tableHref(table.key)}
                  className="flex h-full min-h-14 items-center gap-3 rounded-ctl bg-panel p-2 pr-3 text-ink transition-colors duration-150 hover:bg-panel-edge"
                >
                  <SectionArt section="systems" className="size-10 rounded-[0.875rem]" />
                  <span className="min-w-0 flex-1">
                    <span className="block leading-tight font-extrabold break-words">
                      {table.title}{" "}
                      <span className="font-bold text-muted">({t("shell.searchMatches", { count: table.hits.length })})</span>
                    </span>
                    <span className="mt-0.5 line-clamp-2 text-fine text-muted">
                      {table.hits.map((hit) => hit.name).join(", ")}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export default async function SearchPage(props: Props) {
  const t = await getTranslations();
  return (
    <>
      <PageBand title={t("nav.search")} lead={t("shell.searchPageLead")} />
      <PageBody>
        <div className="min-h-[40dvh]">
          <Suspense fallback={<div className="mt-4" aria-hidden><div className="h-11 max-w-xl rounded-ctl bg-panel motion-safe:animate-pulse" /></div>}>
            <Results {...props} />
          </Suspense>
        </div>
      </PageBody>
    </>
  );
}
