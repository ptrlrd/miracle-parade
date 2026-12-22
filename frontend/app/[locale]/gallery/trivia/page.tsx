import type { Metadata } from "next";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { SharePage } from "@/app/components/share/SharePage";
import { JumpRow, LeafHeading } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { getEntity, listEntities } from "@/lib/api";
import { getDataTable, type DataItem, type DataTable } from "@/lib/data-tables";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { pageMetadata } from "@/lib/seo";
import { loadedOrNone } from "@/lib/systems";
import { TRIVIA_TABLE, triviaCount } from "@/lib/trivia";
import type { Entity } from "@/types/game-data";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("galleryRules.trivia");
  return pageMetadata("/gallery/trivia", { title: t("pageTitle"), description: t("description") });
}

async function loadTable(): Promise<DataTable | null> {
  try {
    return await getDataTable(TRIVIA_TABLE);
  } catch {
    return null;
  }
}

function plain(cell: unknown, locale: Locale): string {
  if (typeof cell === "string") return cell;
  if (typeof cell === "object" && cell !== null && !Array.isArray(cell)) {
    return localize(cell as Record<string, string>, locale);
  }
  return "";
}

export default async function CreatureTriviaPage() {
  const locale = (await getLocale()) as Locale;
  const [t, tAll, table, critters, mors] = await Promise.all([
    getTranslations("galleryRules.trivia"),
    getTranslations(),
    loadTable(),
    loadedOrNone(() => listEntities("critter", { locale })),
    getEntity("neighbor", "mors").catch(() => null),
  ]);
  const byId = new Map<string, Entity>(critters.map((entity) => [entity.id, entity]));
  const sections = table?.sections ?? [];
  const total = triviaCount(table);
  const groups = sections.map((section) => ({
    id: section.id,
    title: localize(section.title, locale),
    rows: section.rows.flatMap((row) => {
      const item: DataItem | undefined = Array.isArray(row.creature) ? row.creature[0] : undefined;
      const clue = plain(row.clue, locale);
      if (!item || !clue) return [];
      const entity = item.ref ? byId.get(item.ref) : undefined;
      return [
        {
          key: item.ref ?? plain(item.name, "eng"),
          anchor: entity?.slug,
          name: entity ? localize(entity.name, locale) : localize(item.name, locale),
          href: entity ? entityHref(entity) : undefined,
          icon: entity?.icon,
          clue,
        },
      ];
    }),
  }));
  const morsName = mors ? localize(mors.name, locale) : "Mors";

  return (
    <>
      <PageData
        href="/gallery/trivia"
        titleKey="galleryRules.trivia.pageTitle"
        descriptionKey="galleryRules.trivia.description"
        kind="CollectionPage"
        parent={{ href: "/gallery", nameKey: "nav.gallery" }}
      />
      <PageBand
        tone="section-gallery"
        crumb={{ href: "/gallery", label: tAll("nav.gallery") }}
        title={t("title")}
        lead={
          <>
            {t("lead", { count: total })}{" "}
            {t.rich("mors", {
              name: morsName,
              link: (chunks) => (
                <Link href="/neighbors/mors" className="link font-extrabold">
                  {chunks}
                </Link>
              ),
            })}
          </>
        }
        actions={<SharePage title={t("title")} />}
      />
      <PageBody>
        {groups.length > 1 && (
          <JumpRow
            label={t("jump")}
            chips={groups.map((group) => ({ id: group.id, label: group.title, count: group.rows.length }))}
          />
        )}
        {groups.map((group) => (
          <section key={group.id} id={group.id} aria-labelledby={`${group.id}-title`} className="scroll-mt-20">
            <LeafHeading
              id={`${group.id}-title`}
              title={group.title}
              tone="gallery"
              variant="article"
              count={group.rows.length}
            />
            <ul className="rounded-ctl border-2 border-line bg-paper px-3 sm:px-4">
              {group.rows.map((row) => (
                <li
                  key={row.key}
                  id={row.anchor}
                  className="scroll-mt-24 grid gap-x-4 gap-y-0.5 border-t border-line py-2.5 first:border-t-0 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]"
                >
                  <span className="flex min-w-0 items-center gap-2 text-small font-bold">
                    {row.icon && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={row.icon}
                        alt=""
                        width={28}
                        height={28}
                        loading="lazy"
                        decoding="async"
                        className="size-7 flex-none object-contain"
                      />
                    )}
                    {row.href ? (
                      <Link href={row.href} className="link break-words">
                        {row.name}
                      </Link>
                    ) : (
                      <span className="break-words">{row.name}</span>
                    )}
                  </span>
                  <span className="min-w-0 text-small text-pretty">{row.clue}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </PageBody>
    </>
  );
}
