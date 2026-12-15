import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PUBLIC_API_URL } from "@/lib/site";
import { ENTITY_KINDS } from "@/types/game-data";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";
import { PageData } from "@/app/components/server/PageData";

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
const TERMS = ["credit", "unofficial", "noArt", "changes"] as const;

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
          <h1>{t("title")}</h1>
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
          <h2 className="text-heading">{t("startTitle")}</h2>
          <p className="mt-2">{t("startBody")}</p>
          <Code>{`curl ${BASE}/critter?limit=3\ncurl ${BASE}/search?q=koi&lang=eng\ncurl ${BASE}/export -o miracleparade.json`}</Code>
          <Code>{`const res = await fetch("${BASE}/neighbor");\nconst neighbors = await res.json();\nconsole.log(neighbors[0].name.eng);`}</Code>
          <p className="mt-3 text-small text-muted">
            {t("kinds")}: {[...ENTITY_KINDS, "guide"].join(", ")}
          </p>
        </section>

        <section className="mt-8">
          <h2 className="text-heading">{t("endpointsTitle")}</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-small">
              <tbody>
                {ENDPOINTS.map(([path, key]) => (
                  <tr key={path} className="border-t border-panel-edge align-top">
                    <th scope="row" className="py-2 pr-4 font-bold whitespace-nowrap">
                      <code>GET /v1{path}</code>
                    </th>
                    <td className="py-2">{t(`endpoint.${key}`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-8 max-w-measure">
          <h2 className="text-heading">{t("rulesTitle")}</h2>
          <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5">
            {RULES.map((key) => (
              <li key={key}>{t(`rule.${key}`)}</li>
            ))}
          </ul>
        </section>

        <section className="mt-8 max-w-measure">
          <h2 className="text-heading">{t("termsTitle")}</h2>
          <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5">
            {TERMS.map((key) => (
              <li key={key}>{t(`term.${key}`)}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
