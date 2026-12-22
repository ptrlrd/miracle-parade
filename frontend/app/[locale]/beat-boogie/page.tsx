import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { StackedTable } from "@/app/components/data/StackedTable";
import { SongPicker, type SongPickerLabels } from "@/app/components/beat-boogie/SongPicker";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { PageData } from "@/app/components/server/PageData";
import { SharePage } from "@/app/components/share/SharePage";
import { LeafHeading } from "@/app/components/ui";
import { JumpRow } from "@/app/components/ui/JumpRow";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { groupSongs, pickerSongs, RHYTHM_TABLE } from "@/lib/beat-boogie";
import { loadTable, type LoadedSection } from "@/lib/data-blocks";
import { getDataTable } from "@/lib/data-tables";
import type { ShownCell, ShownColumn, ShownItem } from "@/lib/data-view";
import { localize } from "@/lib/localize";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("beatBoogie");
  return pageMetadata("/beat-boogie", { title: t("metaTitle"), description: t("metaDescription") });
}

function columnLabel(section: LoadedSection | undefined, key: string): string {
  return section?.columns.find((column) => column.key === key)?.label ?? "";
}

function PrizeList({ items }: { items: ShownItem[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2">
      {items.map((item, at) => (
        <li key={at} className="flex items-center gap-1.5">
          {item.icon && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.icon} alt="" width={28} height={28} loading="lazy" decoding="async" className="size-7 flex-none object-contain" />
          )}
          {item.href ? (
            <Link href={item.href} className="link inline-flex min-h-11 items-center font-bold">
              {item.name}
            </Link>
          ) : (
            <span className="font-bold">{item.name}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

export default async function BeatBoogiePage() {
  const [locale, t, tAll] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations("beatBoogie"),
    getTranslations(),
  ]);
  const lang = HTML_LANG[locale];
  const [loaded, raw] = await Promise.all([loadTable(RHYTHM_TABLE, locale), getDataTable(RHYTHM_TABLE)]);
  const section = (id: string) => loaded?.sections.find((entry) => entry.id === id);
  const songsSection = section("songs");
  const ranksSection = section("ranks");
  const jellySection = section("jelly-rewards");
  const limitsSection = section("limits");
  const afterSection = section("after-limit");
  const grouped = raw ? groupSongs(raw, locale) : null;
  const number = new Intl.NumberFormat(lang);

  const songColumns: ShownColumn[] = grouped
    ? [
        { key: "song", label: columnLabel(songsSection, "song"), type: "text" },
        { key: "tempo", label: columnLabel(songsSection, "tempo"), type: "number" },
        ...grouped.difficulties.map((each) => ({
          key: each.key,
          label: t("notesAt", { difficulty: each.label }),
          type: "number" as const,
        })),
      ]
    : [];
  const songRows: ShownCell[][] = grouped
    ? grouped.songs.map((song) => [
        song.name,
        song.tempo,
        ...grouped.difficulties.map((each) => song.notes[each.key] ?? null),
      ])
    : [];
  const rankColumns: ShownColumn[] = [
    { key: "song", label: columnLabel(ranksSection, "song"), type: "text" },
    ...(["c", "b", "a", "s"] as const).map((key) => ({ key, label: columnLabel(ranksSection, key), type: "number" as const })),
  ];

  const chips = [
    ...(songRows.length > 0 ? [{ id: "songs", label: songsSection?.title ?? t("songs"), count: songRows.length }] : []),
    ...(grouped && grouped.ranksByDifficulty.length > 0
      ? [{ id: "ranks", label: ranksSection?.title ?? t("ranks") }]
      : []),
    ...(jellySection ? [{ id: "jelly-rewards", label: jellySection.title }] : []),
    ...(limitsSection ? [{ id: "limits", label: limitsSection.title }] : []),
    ...(afterSection ? [{ id: "after-limit", label: afterSection.title }] : []),
  ];

  const stepColumns = (jellySection?.columns ?? []).filter((column) => column.key !== "song");
  const picked =
    raw && grouped && songsSection
      ? pickerSongs(raw, locale, stepColumns.map((column) => column.key))
      : [];
  const labels: SongPickerLabels = {
    heading: t("pickerTitle"),
    song: t("songLabel"),
    difficulty: t("difficultyLabel"),
    tempo: columnLabel(songsSection, "tempo"),
    notes: columnLabel(songsSection, "notes"),
    ranksTitle: ranksSection?.title ?? t("ranks"),
    jellyTitle: t("jellyTitle"),
    ranks: (["c", "b", "a", "s"] as const).map((key) => ({ key, label: columnLabel(ranksSection, key) })),
    steps: stepColumns.map((column) => ({ key: column.key, label: column.label })),
  };

  return (
    <>
      <PageData
        href="/beat-boogie"
        titleKey="beatBoogie.metaTitle"
        descriptionKey="beatBoogie.metaDescription"
        kind="CollectionPage"
        parent={{ href: "/systems/money", nameKey: "systems.items.money.name" }}
      />
      <PageBand
        tone="section-shops"
        crumb={{ href: "/systems/money", label: tAll("systems.items.money.name") }}
        title={t("title")}
        lead={loaded?.intro ? <span className="line-clamp-2 sm:line-clamp-none">{loaded.intro}</span> : undefined}
        actions={
          <>
            <Link href="/guides/beat-boogie" className="link inline-flex min-h-11 items-center font-extrabold">
              {t("guideLink")}
            </Link>
            <SharePage title={t("title")} />
          </>
        }
      />
      <PageBody>
        {!loaded ? (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("unavailable")}</p>
        ) : (
          <>
            {picked.length > 0 && grouped && (
              <SongPicker songs={picked} difficulties={grouped.difficulties} labels={labels} lang={lang} />
            )}
            <h2 className="text-headline">{t("tablesTitle")}</h2>
            <JumpRow label={t("jump")} chips={chips} />
            {songRows.length > 0 && (
              <section id="songs" aria-labelledby="songs-title" className="scroll-mt-24">
                <LeafHeading id="songs-title" title={songsSection?.title ?? t("songs")} tone="shops" variant="article" count={songRows.length} />
                <StackedTable columns={songColumns} rows={songRows} lang={lang} />
              </section>
            )}
            {grouped && grouped.ranksByDifficulty.length > 0 && (
              <section id="ranks" aria-labelledby="ranks-title" className="scroll-mt-24">
                <LeafHeading id="ranks-title" title={ranksSection?.title ?? t("ranks")} tone="shops" variant="article" />
                <div className="flex flex-col gap-5">
                  {grouped.ranksByDifficulty.map((difficulty) => (
                    <div key={difficulty.key} id={`ranks-${difficulty.key.toLowerCase()}`} className="scroll-mt-24">
                      <h3 className="mb-2 text-subhead">{difficulty.label}</h3>
                      <StackedTable
                        columns={rankColumns}
                        rows={difficulty.ranks.map((row) => [row.song, row.c, row.b, row.a, row.s])}
                        lang={lang}
                      />
                    </div>
                  ))}
                </div>
              </section>
            )}
            {jellySection && (
              <section id="jelly-rewards" aria-labelledby="jelly-title" className="scroll-mt-24">
                <LeafHeading id="jelly-title" title={jellySection.title} tone="shops" variant="article" count={jellySection.rows.length} />
                <StackedTable columns={jellySection.columns} rows={jellySection.rows} lang={lang} />
              </section>
            )}
            {limitsSection && (
              <section id="limits" aria-labelledby="limits-title" className="scroll-mt-24">
                <LeafHeading id="limits-title" title={limitsSection.title} tone="shops" variant="article" />
                <dl className="grid max-w-measure gap-2">
                  {limitsSection.source.rows.map((row, at) => (
                    <div key={at} className="panel flex items-baseline justify-between gap-4">
                      <dt className="min-w-0 font-bold">
                        {typeof row.rule === "object" && row.rule !== null && !Array.isArray(row.rule) ? localize(row.rule, locale) : ""}
                      </dt>
                      <dd className="flex-none font-display text-lead font-extrabold tabular-nums">
                        {typeof row.value === "number" ? number.format(row.value) : ""}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            {afterSection && (
              <section id="after-limit" aria-labelledby="after-title" className="scroll-mt-24">
                <LeafHeading id="after-title" title={afterSection.title} tone="shops" variant="article" count={afterSection.rows.length} />
                <PrizeList items={afterSection.rows.flatMap((row) => (Array.isArray(row[0]) ? row[0] : []))} />
              </section>
            )}
            <nav aria-label={t("related")}>
              <ul className="flex flex-wrap gap-x-6">
                {[
                  { href: "/neighbors/aleo", label: t("hostLink") },
                  { href: "/currencies/bazaar-jelly", label: t("jellyLink") },
                  { href: "/shops/galactic-bazaar-prize-kiosk", label: t("kioskLink") },
                ].map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="link inline-flex min-h-11 items-center font-extrabold">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </>
        )}
      </PageBody>
    </>
  );
}
