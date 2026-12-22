import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { LeafHeading } from "@/app/components/ui";
import { RowLimit } from "@/app/components/ui/RowLimit";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/locales";
import { listEntities } from "@/lib/api";
import { loadTable, type LoadedSection } from "@/lib/data-blocks";
import type { ShownCell, ShownItem } from "@/lib/data-view";
import { entityHref } from "@/lib/entity-links";
import { isletPage, rowIsletName } from "@/lib/islets";

const COLLAPSED = 8;

function cell(section: LoadedSection, row: number, key: string): ShownCell {
  const at = section.columns.findIndex((column) => column.key === key);
  return at < 0 ? null : (section.rows[row]?.[at] ?? null);
}

function text(value: ShownCell): string {
  return typeof value === "string" ? value : "";
}

function items(value: ShownCell): ShownItem[] {
  return Array.isArray(value) ? value : [];
}

export async function StarseaEncounters() {
  const locale = (await getLocale()) as Locale;
  const [t, table, pages] = await Promise.all([
    getTranslations("starsea"),
    loadTable("islets", locale),
    listEntities("islet"),
  ]);
  const section = table?.sections.find((entry) => entry.id === "encounters");
  if (!section || section.rows.length === 0) return null;
  const limited = (list: ReactNode) =>
    section.rows.length > COLLAPSED ? <RowLimit total={section.rows.length}>{list}</RowLimit> : list;
  return (
    <section id="encounters" aria-labelledby="encounters-title" className="scroll-mt-24">
      <LeafHeading
        id="encounters-title"
        title={section.title}
        tone="starsea"
        variant="article"
        count={section.rows.length}
      />
      <p className="mb-3 max-w-measure text-small">{t("encountersLead")}</p>
      {limited(
        <ul className="grid gap-x-8 lg:grid-cols-2">
          {section.rows.map((_, at) => {
            const name = text(cell(section, at, "islet"));
            const page = isletPage(pages, rowIsletName(section.source.rows[at]));
            const where = [text(cell(section, at, "galaxy")), text(cell(section, at, "zone"))].filter(Boolean).join(" · ");
            return (
              <li
                key={at}
                {...(at >= COLLAPSED ? { "data-extra": "" } : {})}
                className="flex flex-col gap-1 border-b border-line py-2.5"
              >
                <p className="flex flex-wrap items-baseline gap-x-2.5">
                  {page ? (
                    <Link href={entityHref(page)} className="link tap font-display font-extrabold text-ink!">
                      {name}
                    </Link>
                  ) : (
                    <span className="font-display font-extrabold">{name}</span>
                  )}
                  <span className="text-small text-muted">{where}</span>
                </p>
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-small font-bold">
                  {items(cell(section, at, "neighbor")).map((neighbor, index) => (
                    <li key={index} className="inline-flex items-center gap-1.5">
                      {neighbor.icon && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={neighbor.icon} alt="" width={28} height={28} loading="lazy" className="size-7 flex-none object-contain" />
                      )}
                      {neighbor.href ? (
                        <Link href={neighbor.href} className="link tap">
                          {neighbor.name}
                        </Link>
                      ) : (
                        neighbor.name
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>,
      )}
    </section>
  );
}
