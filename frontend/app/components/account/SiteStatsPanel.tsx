"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Button, RuledList, RuledRow } from "@/app/components/ui";
import { editorApi, type Role, type ScanReport, type SearchTotal, type SiteStats } from "@/lib/editor-api";
import { AdminGrid, ChartPanel, ColumnChart, dayColumns, Figures, RankChart, type Rank } from "./AdminCharts";

const ROLES: readonly Role[] = ["admin", "editor", "member"];
const NO_SCANS: ScanReport = {
  today: 0,
  week: 0,
  month: 0,
  byDay: [],
  bySource: {},
  pictures: { dressUp: 0, ordinary: 0 },
  slots: { name: 0, icon: 0, visual: 0, nothing: 0, covered: 0 },
  confidence: null,
  applyRate: null,
  correctionRate: null,
  errors: 0,
  limited: 0,
  medianMs: null,
};
const SOURCE_LABEL: Record<string, "srcDresser" | "srcOutfitPost" | "srcBlueprint"> = {
  dresser: "srcDresser",
  "outfit-post": "srcOutfitPost",
  blueprint: "srcBlueprint",
};

export function SiteStatsPanel() {
  const t = useTranslations("account.admin");
  const e = useTranslations("editor");
  const format = useSiteFormatter();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ attempt: number; stats: SiteStats | null } | null>(null);

  useEffect(() => {
    let current = true;
    editorApi
      .siteStats()
      .then((stats) => {
        if (current) setLoaded({ attempt, stats });
      })
      .catch(() => {
        if (current) setLoaded({ attempt, stats: null });
      });
    return () => {
      current = false;
    };
  }, [attempt]);

  const result = loaded?.attempt === attempt ? loaded : null;
  const stats = result?.stats;
  const scans = stats?.scans ?? NO_SCANS;
  const shortDay = (date: string) =>
    format.dateTime(new Date(`${date}T00:00:00Z`), { month: "short", day: "numeric", timeZone: "UTC" });

  const percent = (share: number | null) => (share === null ? t("noData") : `${Math.round(share * 100)}%`);

  const searchRanks = (rows: SearchTotal[]): Rank[] =>
    rows.map((row) => ({
      key: row.query,
      label: <span className="break-all">{row.query}</span>,
      value: row.searches,
      detail: `${t("picked")} ${format.number(row.clicked)} · ${t("cameUpEmpty")} ${format.number(row.empty)}`,
    }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <h2>{t("title")}</h2>
          <p className="mt-1 text-small text-muted">{t("lead")}</p>
        </div>
        <a href="/api/editor/market/history" target="_blank" rel="noopener" className="link text-small">
          {t("marketHistory")}
        </a>
      </div>
      {!result && <p role="status">{t("loading")}</p>}
      {result && !stats && (
        <div className="flex flex-col items-start gap-2">
          <p role="alert">{t("failed")}</p>
          <Button variant="secondary" size="sm" onClick={() => setAttempt(attempt + 1)}>
            {t("retry")}
          </Button>
        </div>
      )}
      {stats && (
        <>
          <Figures
            items={[
              [t("viewsToday"), format.number(stats.insights.views.today)],
              [t("viewsWeek"), format.number(stats.insights.views.week)],
              [t("searchesWeek"), format.number(stats.insights.searches.week)],
              [t("total"), format.number(stats.accounts.total)],
              [t("newThisWeek"), format.number(stats.accounts.newThisWeek)],
              [t("activeThisWeek"), format.number(stats.accounts.activeThisWeek)],
            ]}
          />
          <Figures
            items={[
              [t("scansToday"), format.number(scans.today)],
              [t("scansWeek"), format.number(scans.week)],
              [t("scansMonth"), format.number(scans.month)],
              [t("scanConfidence"), percent(scans.confidence)],
              [t("scanApply"), percent(scans.applyRate)],
              [t("scanCorrection"), percent(scans.correctionRate)],
            ]}
          />
          <AdminGrid>
            <ChartPanel title={t("scansByDay")}>
              <ColumnChart
                columns={dayColumns(
                  scans.byDay.map((row) => ({ date: row.date, value: row.count })),
                  shortDay,
                )}
                summary={t("scansByDay")}
                valueLabel={t("scansMonth")}
                empty={t("noScans")}
              />
            </ChartPanel>
            <ChartPanel title={t("scansBySource")}>
              <RankChart
                rows={Object.entries(scans.bySource).map(([source, count]) => ({
                  key: source,
                  label: SOURCE_LABEL[source] ? t(SOURCE_LABEL[source]) : source,
                  value: count,
                }))}
                empty={t("noScans")}
              />
            </ChartPanel>
            <ChartPanel title={t("scanKinds")}>
              <RankChart
                rows={[
                  { key: "dressUp", label: t("kindDressUp"), value: scans.pictures.dressUp },
                  { key: "ordinary", label: t("kindOrdinary"), value: scans.pictures.ordinary },
                ]}
                empty={t("noScans")}
              />
            </ChartPanel>
            <ChartPanel title={t("scanSlots")}>
              <RankChart
                rows={[
                  { key: "name", label: t("slotName"), value: scans.slots.name },
                  { key: "icon", label: t("slotIcon"), value: scans.slots.icon },
                  { key: "visual", label: t("slotVisual"), value: scans.slots.visual },
                  { key: "nothing", label: t("slotNothing"), value: scans.slots.nothing },
                  { key: "covered", label: t("slotCovered"), value: scans.slots.covered },
                ]}
                empty={t("noScans")}
              />
            </ChartPanel>
            <ChartPanel title={t("scanQuality")} note={t("scanNote")}>
              <RuledList>
                <RuledRow label={t("scanErrors")}>{format.number(scans.errors)}</RuledRow>
                <RuledRow label={t("scanLimited")}>{format.number(scans.limited)}</RuledRow>
                <RuledRow label={t("scanMedian")}>
                  {scans.medianMs === null ? t("noData") : `${(scans.medianMs / 1000).toFixed(1)} s`}
                </RuledRow>
              </RuledList>
            </ChartPanel>
            <ChartPanel title={t("viewsByDay")}>
              <ColumnChart
                columns={dayColumns(
                  stats.insights.views.byDay.map((row) => ({ date: row.date, value: row.count })),
                  shortDay,
                )}
                summary={t("viewsByDay")}
                valueLabel={t("views")}
                empty={t("noViews")}
              />
            </ChartPanel>
            <ChartPanel title={t("signups")}>
              <ColumnChart
                columns={dayColumns(
                  stats.signups.map((row) => ({ date: row.date, value: row.count })),
                  shortDay,
                )}
                summary={t("signups")}
                valueLabel={t("count")}
                empty={t("noSignups")}
              />
            </ChartPanel>
            <ChartPanel title={t("topPages")}>
              <RankChart
                rows={stats.insights.pages.map((row) => ({
                  key: row.path,
                  label: (
                    <a href={row.path} className="link break-all">
                      {row.path}
                    </a>
                  ),
                  value: row.views,
                }))}
                empty={t("noViews")}
              />
            </ChartPanel>
            <ChartPanel title={t("languages")}>
              <RankChart
                rows={stats.insights.languages.map((row) => ({ key: row.lang, label: row.lang, value: row.views }))}
                empty={t("noViews")}
                limit={15}
              />
            </ChartPanel>
            <ChartPanel title={t("topSearches")} note={t("countNote")}>
              <RankChart rows={searchRanks(stats.insights.searches.top)} empty={t("noSearches")} />
            </ChartPanel>
            <ChartPanel title={t("emptySearches")}>
              <RankChart rows={searchRanks(stats.insights.searches.empty)} empty={t("noSearches")} />
            </ChartPanel>
            <ChartPanel title={t("accounts")}>
              <RuledList>
                <RuledRow label={t("newToday")}>{format.number(stats.accounts.newToday)}</RuledRow>
                <RuledRow label={t("withPlanet")}>{format.number(stats.accounts.withPlanet)}</RuledRow>
                <RuledRow label={t("roles")}>
                  {ROLES.map((role) => `${e(`role.${role}`)} ${format.number(stats.accounts.byRole[role] ?? 0)}`).join(" · ")}
                </RuledRow>
              </RuledList>
            </ChartPanel>
            <ChartPanel title={t("activity")}>
              <RuledList>
                <RuledRow label={t("sessions")}>{format.number(stats.sessions)}</RuledRow>
                <RuledRow label={t("push")}>{format.number(stats.pushSubscriptions)}</RuledRow>
                <RuledRow label={t("pending")}>{format.number(stats.edits.pending)}</RuledRow>
                <RuledRow label={t("byPeople")}>{format.number(stats.edits.byPeople)}</RuledRow>
              </RuledList>
            </ChartPanel>
          </AdminGrid>
        </>
      )}
    </div>
  );
}
