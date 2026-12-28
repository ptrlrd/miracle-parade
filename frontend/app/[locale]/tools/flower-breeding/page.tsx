import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import {
  FlowerBreeder,
  type FlowerSpeciesView,
} from "@/app/components/tools/FlowerBreeder";
import { FlowerChart } from "@/app/components/tools/FlowerChart";
import { HairDyeSection } from "@/app/components/tools/HairDyeSection";
import { JumpRow, LeafHeading, Markdown } from "@/app/components/ui";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import { hasOwnValue, ownMessages } from "@/i18n/messages";
import { Link } from "@/i18n/navigation";
import { getGuide, resolveRefs } from "@/lib/api";
import { backendUrl } from "@/lib/backend";
import { getDataTable } from "@/lib/data-tables";
import { entityHref } from "@/lib/entity-links";
import { hasBreedingPairs, readFlowerBreeding } from "@/lib/flower-breeding";
import { localize } from "@/lib/localize";
import { SEED_SENTENCE, seedKind, seedSource, soldNames } from "@/lib/seed-source";
import { SHOP_TABLE } from "@/lib/shop-listing";
import { faqPageData } from "@/lib/markdown";
import { jsonLd, pageMetadata } from "@/lib/seo";
import { ENTITY_KINDS, type Entity, type EntityKind, type EntityRef, type Localized } from "@/types/game-data";
import { PageData } from "@/app/components/server/PageData";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

const HOW = ["same", "plant", "water", "helper", "bud", "revert"] as const;
const QUESTIONS = ["random", "limit", "pairs", "odds"] as const;
const REF_BATCH = 150;
const CHEAT_SHEET_SLUG = "flower-breeding-cheat-sheet";
const CHEAT_SHEET_PATH = `/guides/${CHEAT_SHEET_SLUG}`;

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

async function FlowerBreedingPage() {
  const [locale, t, table, hairDye, cheatSheet, shops] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations(),
    backendUrl() ? getDataTable("flower-breeding") : null,
    backendUrl() ? getDataTable("hair-dye").catch(() => null) : null,
    getGuide(CHEAT_SHEET_SLUG).catch(() => null),
    backendUrl() ? getDataTable(SHOP_TABLE).catch(() => null) : null,
  ]);
  const dyeFlowers = await entitiesFor(
    (hairDye?.sections.find((section) => section.id === "flowers")?.rows ?? []).flatMap((row) =>
      Array.isArray(row.colour) ? row.colour.flatMap((item) => item.ref ?? []) : [],
    ),
  );
  const cheatSheetText = cheatSheet ? localize(cheatSheet.notes, locale) : "";
  const book = hasBreedingPairs(table) ? readFlowerBreeding(table) : [];
  const entities = await entitiesFor(
    book.flatMap((species) => species.colors.flatMap((color) => color.item.ref ?? [])),
  );

  const sold = soldNames(shops);
  const own = await ownMessages(locale);
  const seedView = (speciesKey: string, seedName: string | undefined, name: Localized) => {
    const source = seedSource(speciesKey, seedName, sold);
    const translated = locale === DEFAULT_LOCALE || hasOwnValue(own, `flowers.${SEED_SENTENCE[seedKind(source)]}`);
    return { source, spoken: localize(name, translated ? locale : DEFAULT_LOCALE) };
  };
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
          ...(color.seed ? seedView(entry.key, color.seedName, entity?.name ?? color.item.name) : {}),
          ...(entity?.icon ? { icon: entity.icon } : {}),
          ...(entity ? { href: entityHref(entity) } : {}),
        };
      }),
    };
  });

  const chips = [
    ...(species.length > 0
      ? [
          { id: "breeder", label: t("flowers.breederTitle") },
          { id: "charts", label: t("flowers.chartsTitle") },
        ]
      : []),
    ...(hairDye ? [{ id: "hair-dye", label: t("flowers.hairDyeTitle") }] : []),
    ...(cheatSheetText ? [{ id: "cheat-sheet", label: t("flowers.cheatSheetTitle") }] : []),
    { id: "how-breeding-works-section", label: t("flowers.howTitle") },
  ];

  return (
    <>
      <PageData
        href="/tools/flower-breeding"
        titleKey="flowers.pageTitle"
        descriptionKey="flowers.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <PageBand
        crumb={{ href: "/tools", label: t("nav.tools") }}
        title={t("flowers.title")}
        lead={t("flowers.lead")}
        actions={<SharePage title={t("flowers.title")} />}
      />
      <PageBody>
        <JumpRow label={t("flowers.jump")} chips={chips} />
        {species.length > 0 ? (
          <div id="breeder" className="scroll-mt-20">
            <FlowerBreeder species={species} />
          </div>
        ) : (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("flowers.noPairs")}</p>
        )}

        {species.length > 0 && (
          <section id="charts" aria-labelledby="flower-charts" className="scroll-mt-20">
            <LeafHeading
              id="flower-charts"
              title={t("flowers.chartsTitle")}
              variant="article"
            />
            <p className="mt-2 max-w-measure text-small">{t("flowers.chartsIntro")}</p>
            <div className="mt-5">
              <FlowerChart species={species} />
            </div>
          </section>
        )}

        {hairDye && <HairDyeSection table={hairDye} locale={locale} lookup={(id) => dyeFlowers.get(id)} />}

        {cheatSheetText && (
          <section id="cheat-sheet" aria-labelledby="flower-cheat-sheet" className="scroll-mt-20">
            <LeafHeading
              id="flower-cheat-sheet"
              title={t("flowers.cheatSheetTitle")}
              variant="article"
            />
            <Markdown className="max-w-[62rem]! [&>p]:max-w-measure [&>ul]:max-w-measure">{cheatSheetText}</Markdown>
            <p className="mt-4 text-small">
              <Link href={CHEAT_SHEET_PATH} className="link inline-flex min-h-11 items-center font-bold sm:min-h-0">
                {t("flowers.cheatSheetLink")}
              </Link>
            </p>
          </section>
        )}

        <section id="how-breeding-works-section" aria-labelledby="how-breeding-works" className="scroll-mt-20">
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
            id="how-breeding-works"
            title={t("flowers.howTitle")}
            variant="article"
          />
          <ul className="max-w-measure list-disc space-y-1 pl-5">
            {HOW.map((key) => (
              <li key={key}>{t(`flowers.how.${key}`)}</li>
            ))}
          </ul>
          <dl className="mt-5 grid gap-x-8 gap-y-4 lg:grid-cols-2">
            {QUESTIONS.map((key) => (
              <div key={key} className="max-w-measure">
                <dt className="font-display text-base font-extrabold text-ink">
                  {t(`flowers.faq.${key}.q`)}
                </dt>
                <dd className="mt-1 text-small">{t(`flowers.faq.${key}.a`)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 max-w-measure text-small text-muted">
            {t("flowers.credit")}
          </p>
        </section>
      </PageBody>
    </>
  );
}

export default withMessages(["flowers"], FlowerBreedingPage);
