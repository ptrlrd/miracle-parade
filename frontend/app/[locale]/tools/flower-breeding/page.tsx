import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Flower2 } from "lucide-react";
import {
  FlowerBreeder,
  type FlowerSpeciesView,
} from "@/app/components/tools/FlowerBreeder";
import { LeafHeading, SectionMark } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { resolveRefs } from "@/lib/api";
import { backendUrl } from "@/lib/backend";
import { getDataTable } from "@/lib/data-tables";
import { entityHref } from "@/lib/entity-links";
import { hasBreedingPairs, readFlowerBreeding } from "@/lib/flower-breeding";
import { localize } from "@/lib/localize";
import { faqPageData } from "@/lib/markdown";
import { jsonLd, pageMetadata } from "@/lib/seo";
import { ENTITY_KINDS, type Entity, type EntityKind, type EntityRef } from "@/types/game-data";
import { PageData } from "@/app/components/server/PageData";

const HOW = ["same", "plant", "water", "helper", "bud", "revert"] as const;
const QUESTIONS = ["random", "limit", "pairs", "odds"] as const;
const REF_BATCH = 150;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("flowers");
  return pageMetadata("/tools/flower-breeding", {
    title: t("pageTitle"),
    description: t("lead"),
  });
}

function toRef(id: string): EntityRef | null {
  const kind = id.split(".")[0] as EntityKind;
  return ENTITY_KINDS.includes(kind) ? { kind, id } : null;
}

async function entitiesFor(ids: string[]): Promise<Map<string, Entity>> {
  const refs = [...new Set(ids)].map(toRef).filter((ref) => ref !== null);
  const batches: EntityRef[][] = [];
  for (let at = 0; at < refs.length; at += REF_BATCH) batches.push(refs.slice(at, at + REF_BATCH));
  const found = await Promise.all(batches.map((batch) => resolveRefs(batch)));
  return new Map(found.flat().map((entity) => [entity.id, entity]));
}

function shortName(name: string, species: string): string {
  const suffix = ` ${species}`;
  return name.length > suffix.length && name.endsWith(suffix)
    ? name.slice(0, -suffix.length)
    : name;
}

export default async function FlowerBreedingPage() {
  const [locale, t, table] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations(),
    backendUrl() ? getDataTable("flower-breeding") : null,
  ]);
  const book = hasBreedingPairs(table) ? readFlowerBreeding(table) : [];
  const entities = await entitiesFor(
    book.flatMap((species) => species.colors.flatMap((color) => color.item.ref ?? [])),
  );

  const species: FlowerSpeciesView[] = book.map((entry) => {
    const speciesName = localize(entry.name, locale);
    return {
      key: entry.key,
      name: speciesName,
      pairs: entry.pairs,
      colors: entry.colors.map((color) => {
        const entity = color.item.ref ? entities.get(color.item.ref) : undefined;
        const name = entity ? localize(entity.name, locale) : localize(color.item.name, locale);
        return {
          key: color.key,
          name,
          short: shortName(name, speciesName),
          tier: localize(color.tier, locale),
          seed: color.seed,
          ...(entity?.icon ? { icon: entity.icon } : {}),
          ...(entity ? { href: entityHref(entity) } : {}),
        };
      }),
    };
  });

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/flower-breeding"
        titleKey="flowers.pageTitle"
        descriptionKey="flowers.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <div className="sheet section-starsea flex flex-col gap-6 p-3.5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/tools" className="link">
              {t("nav.tools")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <SectionMark tone="action" icon={Flower2} className="size-8 sm:size-9" />
            <h1>{t("flowers.title")}</h1>
          </div>
          <p className="mt-2 max-w-[68ch] text-small sm:text-base">{t("flowers.lead")}</p>
        </header>

        {species.length > 0 ? (
          <FlowerBreeder species={species} />
        ) : (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("flowers.noPairs")}</p>
        )}

        <section aria-labelledby="how-breeding-works">
          <LeafHeading
            id="how-breeding-works"
            title={t("flowers.howTitle")}
            tone="starsea"
            icon={Flower2}
            variant="article"
          />
          <ul className="max-w-[68ch] list-disc space-y-1 pl-5">
            {HOW.map((key) => (
              <li key={key}>{t(`flowers.how.${key}`)}</li>
            ))}
          </ul>
          <p className="mt-3 max-w-[68ch] text-small text-muted">
            {t("flowers.credit")}{" "}
            <Link href="/data/flower-breeding" className="link">
              {t("flowers.fullTable")}
            </Link>
          </p>
        </section>

        <section aria-labelledby="breeding-questions">
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: jsonLd(
                faqPageData(
                  QUESTIONS.map((key) => ({
                    question: t(`flowers.faq.${key}.q`),
                    answer: t(`flowers.faq.${key}.a`),
                  })),
                ),
              ),
            }}
          />
          <LeafHeading
            id="breeding-questions"
            title={t("flowers.faqTitle")}
            tone="starsea"
            icon={Flower2}
            variant="article"
          />
          <ul className="grid max-w-[72ch] gap-2">
            {QUESTIONS.map((key) => (
              <li key={key}>
                <details name="faq" className="panel group">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-display text-subhead font-extrabold [&::-webkit-details-marker]:hidden">
                    <span>{t(`flowers.faq.${key}.q`)}</span>
                    <span
                      aria-hidden
                      className="shrink-0 text-muted transition-transform group-open:rotate-45 motion-reduce:transition-none"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-2 pb-1">{t(`flowers.faq.${key}.a`)}</p>
                </details>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
