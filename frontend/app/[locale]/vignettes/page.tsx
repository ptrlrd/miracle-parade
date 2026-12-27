import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";
import { DetailKeys } from "@/app/components/vignettes/DetailKeys";
import { StarFilter } from "@/app/components/vignettes/StarFilter";
import { VignetteCards, type WayWords } from "@/app/components/vignettes/VignetteCards";
import { Spoken } from "@/app/components/entity/Spoken";
import { JumpRow } from "@/app/components/ui/JumpRow";
import { LeafHeading } from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { voices } from "@/i18n/voices";
import { listEntities } from "@/lib/api";
import { getDataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import { pageMetadata } from "@/lib/seo";
import { listingsFromTable, SHOP_TABLE } from "@/lib/shop-listing";
import { pieceWay } from "@/lib/vignette-cost";
import {
  fieldLabels,
  groupTotals,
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
  const [locale, t, table, shops] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations(),
    getDataTable(VIGNETTES_TABLE),
    getDataTable(SHOP_TABLE).catch(() => null),
  ]);
  const kinds = table ? wantedKinds(table).filter((kind): kind is EntityKind => (ENTITY_KINDS as readonly string[]).includes(kind)) : [];
  const lists = await Promise.all(kinds.map((kind) => listEntities(kind)));
  const byId = new Map<string, Entity>(lists.flat().map((entity) => [entity.id, entity]));
  const lookup = (id: string) => byId.get(id);
  const listings = listingsFromTable(shops, locale);
  const groups = table
    ? shapeVignettes(table, locale, lookup, (entity) => pieceWay(entity, listings.get(entity.id) ?? [], locale))
    : [];
  const { say } = await voices(locale);
  const totals = groupTotals(groups);
  const total = say("vignettes.totals");
  const words: WayWords = (way) => {
    if (way.type === "craft") return t("detail.craft");
    if (!way.short) return way.label;
    if (!("neighbor" in way.short)) return t(`detail.sourceShort.${way.short.key}`);
    const { key, neighbor } = way.short;
    const giver = lists.flat().find((each) => each.kind === "neighbor" && each.name.eng === neighbor);
    return t(`detail.sourceShort.${key}`, { name: giver ? localize(giver.name, locale) : neighbor });
  };
  const levels = table ? skillLevels(table, locale, lookup) : [];
  const labels = table ? fieldLabels(table, locale) : {};
  const skillTitle = table?.sections.find((section) => section.id === "decorating-skill")?.title;
  const skillName = skillTitle ? localize(skillTitle, locale) : t("vignettes.skillTitle");

  return (
    <>
      <PageData
        href="/vignettes"
        titleKey="vignettes.pageTitle"
        descriptionKey="vignettes.lead"
        kind="CollectionPage"
      />
      <PageBand
        tone="section-furniture"
        title={t("vignettes.title")}
        lead={t("vignettes.lead")}
        actions={
          <>
            <Link href="/guides/vignettes" className="link inline-flex min-h-11 items-center font-extrabold">
              {t("vignettes.guideLink")}
            </Link>
            <SharePage title={t("vignettes.title")} />
          </>
        }
      />
      <PageBody>
        {groups.length === 0 ? (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("vignettes.unavailable")}</p>
        ) : (
          <>
            {totals.footprints > 0 && (
              <p className="max-w-measure font-bold">
                <Spoken locale={total.locale}>
                  {total.t("vignettes.totals", { count: totals.count, total: total.format.number(totals.footprints) })}
                </Spoken>
              </p>
            )}
            <JumpRow
              label={t("vignettes.jumpTo")}
              chips={[
                ...groups.map((group) => ({ id: group.id, label: group.title, count: group.tiles.length })),
                ...(levels.length > 0 ? [{ id: "decorating-skill", label: skillName }] : []),
              ]}
            />
            <StarFilter target="vignette-groups" />
            <div id="vignette-groups" className="flex flex-col gap-6">
              <VignetteCards groups={groups} labels={labels} voices={say} words={words} />
            </div>
            <DetailKeys />
          </>
        )}
        {levels.length > 0 && (
          <section id="decorating-skill" aria-labelledby="skill-title" className="scroll-mt-24">
            <LeafHeading
              id="skill-title"
              title={skillName}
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
      </PageBody>
    </>
  );
}

export default withMessages(["vignettes"], VignettesPage);
