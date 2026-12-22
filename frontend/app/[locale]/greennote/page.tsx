import { entityPath } from "@/lib/entity-links";
import type { Metadata } from "next";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { getLocale, getTranslations } from "next-intl/server";
import { GuideCard } from "@/app/components/guides/GuideCard";
import { PageData } from "@/app/components/server/PageData";
import { SharePage } from "@/app/components/share/SharePage";
import { FarmingTables } from "@/app/components/greennote/FarmingTables";
import { ToolCard } from "@/app/components/tools/ToolCard";
import { JumpRow, LeafHeading } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { listGuides, resolveRefs, type Guide } from "@/lib/api";
import { getDataTable, type DataTable } from "@/lib/data-tables";
import {
  CROP_GALLERY_HREF,
  FARMING_GUIDES,
  GREENNOTE_TABLES,
  SECTION_PLANS,
  TOOL_STRIP,
  farmingLevels,
  neededRefs,
  sectionHref,
  summaryFacts,
  type GreennoteTableKey,
  type GreennoteTables,
  type RewardItem,
  type Say,
} from "@/lib/greennote";
import { localize } from "@/lib/localize";
import { pageMetadata } from "@/lib/seo";
import { inListedOrder, loadedOrNone } from "@/lib/systems";
import { toolLink } from "@/lib/tool-links";
import type { Entity } from "@/types/game-data";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("greennote");
  return pageMetadata("/greennote", { title: t("pageTitle"), description: t("description") });
}

async function loadTable(key: GreennoteTableKey): Promise<DataTable | null> {
  try {
    return await getDataTable(key);
  } catch {
    return null;
  }
}

async function loadTables(): Promise<GreennoteTables> {
  const loaded = await Promise.all(GREENNOTE_TABLES.map(loadTable));
  return Object.fromEntries(GREENNOTE_TABLES.map((key, at) => [key, loaded[at]]));
}

function ItemChips({ items }: { items: RewardItem[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="mt-1.5 flex flex-wrap gap-1.5">
      {items.map((reward, at) => (
        <li key={`${reward.name}-${at}`} className="min-w-0 max-w-full">
          {reward.href ? (
            <Link href={reward.href} className={`${linkChip} link`}>
              <span className="min-w-0 wrap-anywhere">{reward.name}</span>
              {reward.qty !== undefined && <span className="tabular-nums">×{reward.qty}</span>}
            </Link>
          ) : (
            <span className={chip}>
              <span className="min-w-0 wrap-anywhere">{reward.name}</span>
              {reward.qty !== undefined && <span className="tabular-nums">×{reward.qty}</span>}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

const chip =
  "inline-flex min-h-7 max-w-full items-baseline gap-1 rounded-tag border border-line bg-chip px-2.5 py-0.5 text-fine";
const linkChip =
  "inline-flex min-h-11 max-w-full items-center gap-1 rounded-tag border border-line-strong bg-chip px-2.5 py-0.5 text-fine";

export default async function GreenNotePage() {
  const [locale, t, tables, guides] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations(),
    loadTables(),
    loadedOrNone(listGuides),
  ]);
  const entities = await loadedOrNone<Entity>(() => resolveRefs(neededRefs(tables)));
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const lookup = (id: string) => byId.get(id);
  const translate = t as unknown as Say;
  const say: Say = (key, values) => translate(`greennote.facts.${key}`, values);
  const levels = farmingLevels(tables.farming, locale, lookup);
  const facts = summaryFacts(tables, locale, lookup, say);
  const guideBySlug = new Map(guides.map((guide) => [guide.slug, guide]));
  const stripGuides = inListedOrder<Guide>(FARMING_GUIDES, guides, (guide) => guide.slug);
  const stripTools = TOOL_STRIP.flatMap((href) => toolLink(href) ?? []);
  const chips = [
    ...(levels.length > 0 ? [{ id: "levels", label: t("greennote.levels.title") }] : []),
    ...SECTION_PLANS.map((plan) => ({ id: `gn-${plan.id}`, label: t(`greennote.sections.${plan.id}.title`) })),
    ...(tables["crop-grades"] ? [{ id: "crops", label: t("greennote.crops.title") }] : []),
    ...(tables.farming ? [{ id: "farming-rules", label: t("greennote.rules.title") }] : []),
    ...(tables["growth-stages"] ? [{ id: "stages", label: t("greennote.stagesFull.title") }] : []),
    { id: "gn-tools", label: t("greennote.tools") },
    ...(stripGuides.length > 0 ? [{ id: "gn-guides", label: t("greennote.guides") }] : []),
  ];

  return (
    <>
      <PageData
        href="/greennote"
        titleKey="greennote.title"
        descriptionKey="greennote.description"
        kind="CollectionPage"
      />
      <PageBand
        tone="section-gallery"
        title={t("greennote.title")}
        lead={t("greennote.lead")}
        actions={<SharePage title={t("greennote.title")} />}
      />
      <PageBody>
        <JumpRow label={t("greennote.jump")} chips={chips} />

        {levels.length > 0 && (
          <section id="levels" aria-labelledby="levels-title" className="scroll-mt-20">
            <LeafHeading
              id="levels-title"
              title={t("greennote.levels.title")}
              tone="gallery"
              variant="article"
              count={levels.length}
            />
            <p className="mb-3 max-w-measure text-small">{t("greennote.levels.lead")}</p>
            <ol className="flex flex-col">
              {levels.map((entry) => (
                <li
                  key={entry.level}
                  className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-3 border-t border-line py-3 first:border-t-0 sm:grid-cols-[3.5rem_minmax(0,1fr)] sm:gap-x-4"
                >
                  <span
                    aria-label={t("greennote.levels.level", { level: entry.level })}
                    className="flex size-12 flex-col items-center justify-center rounded-ctl bg-tile-green font-display leading-none font-extrabold text-ink sm:size-14"
                  >
                    <span className="text-micro">{t("greennote.levels.short")}</span>
                    <span className="text-lead tabular-nums">{entry.level}</span>
                  </span>
                  <div className="min-w-0">
                    {entry.goal && <p className="font-extrabold text-ink">{entry.goal}</p>}
                    {entry.perk && <p className="mt-0.5 text-small">{entry.perk}</p>}
                    <ItemChips items={entry.rewards} />
                    {entry.unlocked.length > 0 && (
                      <>
                        <p className="mt-2 text-fine font-extrabold text-muted">{t("greennote.levels.unlocked")}</p>
                        <ItemChips items={entry.unlocked} />
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          {SECTION_PLANS.map((plan) => {
            const sectionGuides = plan.guides.flatMap((slug) => guideBySlug.get(slug) ?? []);
            const sectionTools = plan.tools.flatMap((href) => toolLink(href) ?? []);
            const list = facts[plan.id];
            return (
              <section
                key={plan.id}
                id={`gn-${plan.id}`}
                aria-labelledby={`gn-${plan.id}-title`}
                className="panel scroll-mt-20"
              >
                <LeafHeading
                  id={`gn-${plan.id}-title`}
                  title={t(`greennote.sections.${plan.id}.title`)}
                  tone="gallery"
                  variant="article"
                />
                <p className="text-small">{t(`greennote.sections.${plan.id}.lead`)}</p>
                {list.length > 0 && (
                  <ul className="mt-3 flex flex-col">
                    {list.map((fact, at) => (
                      <li key={`${fact.label}-${at}`} className="border-t border-rule py-2 first:border-t-0">
                        <p className="flex flex-wrap items-baseline gap-x-2">
                          <span className="font-extrabold text-ink">{fact.label}</span>
                          {fact.tag && <span className="text-fine font-bold text-muted">{fact.tag}</span>}
                        </p>
                        {fact.detail && <p className="text-small">{fact.detail}</p>}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-small font-extrabold">
                  {!sectionHref(plan).startsWith("/greennote") && (
                    <Link href={sectionHref(plan)} className="link max-sm:inline-flex max-sm:min-h-11 max-sm:items-center">
                      {t("greennote.fullTable")}
                    </Link>
                  )}
                  {sectionTools.map((tool) => (
                    <Link key={tool.key} href={tool.href} className="link max-sm:inline-flex max-sm:min-h-11 max-sm:items-center">
                      {t(`toolsPage.items.${tool.key}.title`)}
                    </Link>
                  ))}
                  {sectionGuides.map((guide) => (
                    <Link key={guide.slug} href={entityPath({ kind: "guide", slug: guide.slug })} className="link max-sm:inline-flex max-sm:min-h-11 max-sm:items-center">
                      {localize(guide.name, locale)}
                    </Link>
                  ))}
                  {plan.gallery && (
                    <Link href={CROP_GALLERY_HREF} className="link max-sm:inline-flex max-sm:min-h-11 max-sm:items-center">
                      {t("greennote.cropsLink")}
                    </Link>
                  )}
                </p>
              </section>
            );
          })}
        </div>

        <FarmingTables
          farming={tables.farming}
          cropGrades={tables["crop-grades"]}
          growth={tables["growth-stages"]}
        />

        <section id="gn-tools" aria-labelledby="gn-tools-title" className="scroll-mt-20">
          <LeafHeading id="gn-tools-title" title={t("greennote.tools")} tone="gallery" variant="article" />
          <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {stripTools.map((tool) => (
              <li key={tool.key}>
                <ToolCard
                  tool={tool}
                  title={t(`toolsPage.items.${tool.key}.title`)}
                  body={t(`toolsPage.items.${tool.key}.body`)}
                />
              </li>
            ))}
          </ul>
        </section>

        {stripGuides.length > 0 && (
          <section id="gn-guides" aria-labelledby="gn-guides-title" className="scroll-mt-20">
            <LeafHeading
              id="gn-guides-title"
              title={t("greennote.guides")}
              tone="gallery"
              variant="article"
              count={stripGuides.length}
            />
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {stripGuides.map((guide) => (
                <li key={guide.id}>
                  <GuideCard guide={guide} locale={locale} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </PageBody>
    </>
  );
}
