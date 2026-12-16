import type { Metadata } from "next";
import type React from "react";
import { getTranslations } from "next-intl/server";
import { PUBLIC_API_URL } from "@/lib/site";
import { ENTITY_KINDS } from "@/types/game-data";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";
import { PageData } from "@/app/components/server/PageData";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { LeafHeading } from "@/app/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("developers");
  return pageMetadata("/developers", { title: t("title"), description: t("lead") });
}

const BASE = `${PUBLIC_API_URL}/v1`;
const ENDPOINTS = [
  ["/{kind}", "list"],
  ["/{kind}/{slug}", "one"],
  ["/{kind}/{id}/backlinks", "backlinks"],
  ["/entities?ids=", "byId"],
  ["/search?q=&lang=", "search"],
  ["/retrieve?q=&lang=&limit=", "retrieve"],
  ["/icons?group=&lang=", "icons"],
  ["/updates", "updates"],
  ["/datasets/calendar", "calendar"],
  ["/news?since=&limit=", "news"],
  ["/official-posts?limit=", "officialPosts"],
  ["/export", "export"],
] as const;
const RULES = ["open", "limit", "cache", "ids", "locales", "released"] as const;
const LOOKUP_ENDPOINTS = [
  ["POST /v1/market/planets/job", "submit"],
  ["GET /v1/market/planets/job/{id}", "follow"],
] as const;
const LOOKUP_STATUSES = ["queued", "running", "ok", "failed"] as const;
const LOOKUP_WHYS = ["shape", "not_found", "door", "revoked", "day", "down", "later"] as const;
const LOOKUP_ERRORS = [
  ["404", "notFound"],
  ["409", "many"],
  ["429", "cooldown"],
] as const;
const LOOKUP_RULES = ["waiting", "listed", "memory", "kept"] as const;
const LOOKUP_EXAMPLE = `curl -X POST ${BASE}/market/planets/job \\
  -H "content-type: application/json" \\
  -d '{"code": "eur ab23cd34"}'

{"id": 1, "code": "EUR-AB23CD34", "server": "eu", "status": "queued",
 "why": null, "position": 0, "wait_s": 0, "paused": false, "planet": null}

curl ${BASE}/market/planets/job/1`;
const TERMS = ["credit", "unofficial", "noArt", "changes"] as const;

function inlineCode(chunks: React.ReactNode) {
  return <code className="rounded-tag bg-panel-edge px-1.5 py-0.5 text-[0.92em]">{chunks}</code>;
}

function TermList({
  rows,
}: {
  rows: readonly { term: string; body: React.ReactNode }[];
}) {
  return (
    <dl className="mt-3 flex flex-col text-small">
      {rows.map(({ term, body }) => (
        <div
          key={term}
          className="flex flex-col gap-1 border-t border-panel-edge py-2.5 sm:grid sm:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] sm:gap-4"
        >
          <dt className="min-w-0">
            <code className="inline-block max-w-full rounded-tag bg-panel-edge px-2 py-0.5 font-bold [overflow-wrap:anywhere]">
              {term}
            </code>
          </dt>
          <dd className="min-w-0">{body}</dd>
        </div>
      ))}
    </dl>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre className="mt-3 overflow-x-auto rounded-ctl bg-panel-edge px-3.5 py-3 text-small">
      <code>{children}</code>
    </pre>
  );
}

export default async function DevelopersPage() {
  const t = await getTranslations("developers");
  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/developers"
        titleKey="developers.title"
        descriptionKey="developers.lead"
        kind="WebPage"
      />
      <div className="sheet p-4 sm:p-[1.625rem]">
        <header className="max-w-measure">
          <div className="flex items-center gap-2.5">
            <TitleMark name="code" />
            <h1>{t("title")}</h1>
          </div>
          <p className="mt-3 text-lead">{t("lead")}</p>
          <p className="mt-4">
            <a href={`${PUBLIC_API_URL}/docs`} className="link font-extrabold">
              {t("docsLink")}
            </a>
          </p>
          <p className="mt-2">
            <Link href="/developers/icons" className="link font-extrabold">
              {t("iconsLink")}
            </Link>
          </p>
        </header>

        <section className="mt-8 max-w-measure">
          <LeafHeading id="dev-start" title={t("startTitle")} tone="action" variant="article" />
          <p>{t("startBody")}</p>
          <Code>{`curl ${BASE}/critter?limit=3\ncurl ${BASE}/search?q=koi&lang=eng\ncurl ${BASE}/export -o miracleparade.json`}</Code>
          <Code>{`const res = await fetch("${BASE}/neighbor");\nconst neighbors = await res.json();\nconsole.log(neighbors[0].name.eng);`}</Code>
          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-small">
            <span className="mr-1 font-bold text-muted">{t("kinds")}</span>
            {[...ENTITY_KINDS, "guide"].map((kind) => (
              <code key={kind} className="rounded-tag border-2 border-line bg-chip px-1.5 text-fine leading-6">
                {kind}
              </code>
            ))}
          </div>
        </section>

        <section className="mt-8">
          <LeafHeading id="dev-endpoints" title={t("endpointsTitle")} tone="action" variant="article" />
          <dl className="flex flex-col text-small">
            {ENDPOINTS.map(([path, key]) => (
              <div
                key={path}
                className="flex flex-col gap-1 border-t border-panel-edge py-2.5 sm:grid sm:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] sm:gap-4"
              >
                <dt className="min-w-0">
                  <code className="inline-block max-w-full rounded-tag bg-panel-edge px-2 py-0.5 font-bold [overflow-wrap:anywhere]">
                    GET /v1{path}
                  </code>
                </dt>
                <dd className="min-w-0">{t.rich(`endpoint.${key}`, { code: inlineCode })}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-8">
          <LeafHeading id="dev-lookup" title={t("lookup.title")} tone="action" variant="article" />
          <p className="max-w-measure">{t.rich("lookup.body", { code: inlineCode })}</p>
          <TermList
            rows={LOOKUP_ENDPOINTS.map(([term, key]) => ({
              term,
              body: t.rich(`lookup.endpoint.${key}`, { code: inlineCode }),
            }))}
          />
          <Code>{LOOKUP_EXAMPLE}</Code>
          <h3 className="mt-5 text-subhead">{t("lookup.statusTitle")}</h3>
          <TermList
            rows={LOOKUP_STATUSES.map((key) => ({
              term: key,
              body: t.rich(`lookup.status.${key}`, { code: inlineCode }),
            }))}
          />
          <h3 className="mt-5 text-subhead">{t("lookup.whyTitle")}</h3>
          <TermList
            rows={LOOKUP_WHYS.map((key) => ({
              term: key,
              body: t.rich(`lookup.why.${key}`, { code: inlineCode }),
            }))}
          />
          <h3 className="mt-5 text-subhead">{t("lookup.errorsTitle")}</h3>
          <TermList
            rows={LOOKUP_ERRORS.map(([status, key]) => ({
              term: status,
              body: t(`lookup.error.${key}`),
            }))}
          />
          <ul className="mt-3 flex max-w-measure list-disc flex-col gap-1.5 pl-5">
            <li>{t.rich("lookup.errorShape", { code: inlineCode })}</li>
            {LOOKUP_RULES.map((key) => (
              <li key={key}>{t.rich(`lookup.rule.${key}`, { code: inlineCode })}</li>
            ))}
          </ul>
        </section>

        <section className="mt-8 max-w-measure">
          <LeafHeading id="dev-rules" title={t("rulesTitle")} tone="action" variant="article" />
          <ul className="flex list-disc flex-col gap-1.5 pl-5">
            {RULES.map((key) => (
              <li key={key}>{t(`rule.${key}`)}</li>
            ))}
          </ul>
        </section>

        <section className="mt-8 max-w-measure">
          <LeafHeading id="dev-terms" title={t("termsTitle")} tone="action" variant="article" />
          <ul className="flex list-disc flex-col gap-1.5 pl-5">
            {TERMS.map((key) => (
              <li key={key}>{t(`term.${key}`)}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
