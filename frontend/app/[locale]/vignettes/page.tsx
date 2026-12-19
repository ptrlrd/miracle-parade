import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { PageData } from "@/app/components/server/PageData";
import { SharePage } from "@/app/components/share/SharePage";
import { withMessages } from "@/app/components/shell/withMessages";
import { VignetteGrid } from "@/app/components/vignettes/VignetteGrid";
import { LeafHeading } from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { listEntities } from "@/lib/api";
import { getDataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import { pageMetadata } from "@/lib/seo";
import {
  fieldLabels,
  shapeVignettes,
  skillLevels,
  VIGNETTES_TABLE,
  wantedKinds,
  type TileItem,
} from "@/lib/vignettes";
import { ENTITY_KINDS, type Entity, type EntityKind } from "@/types/game-data";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vignettes");
  return pageMetadata("/vignettes", { title: t("pageTitle"), description: t("lead") });
}

function Rewards({ items }: { items: TileItem[] }) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1">
      {items.map((item, n) => (
        <li key={n} className="flex items-center gap-1.5">
          {item.icon && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.icon} alt="" loading="lazy" decoding="async" className="size-6 flex-none object-contain" />
          )}
          {item.href ? (
            <Link href={item.href} className="link">
              {item.name}
            </Link>
          ) : (
            <span>{item.name}</span>
          )}
          {item.qty !== undefined && <span className="text-muted tabular-nums">×{item.qty}</span>}
        </li>
      ))}
    </ul>
  );
}

async function VignettesPage() {
  const [locale, t, table] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations(),
    getDataTable(VIGNETTES_TABLE),
  ]);
  const kinds = table ? wantedKinds(table).filter((kind): kind is EntityKind => (ENTITY_KINDS as readonly string[]).includes(kind)) : [];
  const lists = await Promise.all(kinds.map((kind) => listEntities(kind)));
  const byId = new Map<string, Entity>(lists.flat().map((entity) => [entity.id, entity]));
  const lookup = (id: string) => byId.get(id);
  const groups = table ? shapeVignettes(table, locale, lookup) : [];
  const levels = table ? skillLevels(table, locale, lookup) : [];
  const labels = table ? fieldLabels(table, locale) : {};
  const skillTitle = table?.sections.find((section) => section.id === "decorating-skill")?.title;

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/vignettes"
        titleKey="vignettes.pageTitle"
        descriptionKey="vignettes.lead"
        kind="CollectionPage"
        parent={{ href: "/data", nameKey: "nav.data" }}
      />
      <div className="sheet section-furniture flex flex-col gap-6 p-3.5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/systems/home" className="link">
              {t("systems.items.home.name")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <TitleMark name="cottage" />
            <h1 className="min-w-0 break-words">{t("vignettes.title")}</h1>
            <SharePage title={t("vignettes.title")} className="ms-auto shrink-0" />
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">{t("vignettes.lead")}</p>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-small">
            <Link href="/guides/vignettes" className="link font-extrabold">
              {t("vignettes.guideLink")}
            </Link>
            <Link href={`/data/${VIGNETTES_TABLE}`} className="link font-extrabold">
              {t("vignettes.dataLink")}
            </Link>
          </p>
        </header>
        {groups.length === 0 ? (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("vignettes.unavailable")}</p>
        ) : (
          <VignetteGrid groups={groups} labels={labels} />
        )}
        {levels.length > 0 && (
          <section aria-labelledby="skill-title">
            <LeafHeading
              id="skill-title"
              title={skillTitle ? localize(skillTitle, locale) : t("vignettes.skillTitle")}
              tone="furniture"
              variant="article"
              count={levels.length}
            />
            <ol lang={HTML_LANG[locale]} className="mt-2.5 flex flex-col gap-2">
              {levels.map((level) => (
                <li key={level.level} className="panel flex flex-col gap-1">
                  <p className="font-display font-extrabold">
                    <span className="me-2 text-muted tabular-nums">{t("vignettes.level", { level: level.level })}</span>
                    {level.title}
                  </p>
                  {level.unlocks.length > 0 && <p className="text-small">{level.unlocks.join("; ")}</p>}
                  {level.rewards.length > 0 && <Rewards items={level.rewards} />}
                  {level.blueprints !== null && (
                    <p className="text-fine text-muted">{`${labels.blueprints ?? t("vignettes.blueprints")}: ${level.blueprints}`}</p>
                  )}
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </div>
  );
}

export default withMessages(["vignettes"], VignettesPage);
