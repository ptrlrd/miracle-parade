"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Button, RuledList, RuledRow } from "@/app/components/ui";
import { editorApi, type Role, type SearchTotal, type SiteStats } from "@/lib/editor-api";

const ROLES: readonly Role[] = ["admin", "editor", "member"];

function CountTable({
  caption,
  head,
  rows,
  empty,
}: {
  caption: string;
  head: string[];
  rows: ReactNode[][];
  empty: string;
}) {
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-left text-small">
        <caption className="pb-1 text-left font-display font-extrabold">{caption}</caption>
        <thead>
          <tr className="border-b-2 border-line-strong font-display">
            {head.map((label, index) => (
              <th key={label} scope="col" className={index === 0 ? "py-1.5 pr-3" : "py-1.5 pl-3 text-right"}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={head.length} className="py-2 text-muted">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((cells, at) => (
              <tr key={at} className="border-b-2 border-dashed border-rule">
                {cells.map((cell, index) => (
                  <td
                    key={index}
                    className={index === 0 ? "py-1.5 pr-3" : "py-1.5 pl-3 text-right font-bold tabular-nums"}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function SiteStatsPanel() {
  const t = useTranslations("account.admin");
  const e = useTranslations("editor");
  const format = useFormatter();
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
  const day = (date: string) =>
    format.dateTime(new Date(`${date}T00:00:00Z`), {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });

  const searchRow = (row: SearchTotal): ReactNode[] => [
    <span key={row.query} className="break-all">
      {row.query}
    </span>,
    format.number(row.searches),
    format.number(row.clicked),
    format.number(row.empty),
  ];

  return (
    <div className="flex max-w-[44rem] flex-col gap-4">
      <div>
        <h2>{t("title")}</h2>
        <p className="mt-1 text-small text-muted">{t("lead")}</p>
        <p className="mt-1 text-small">
          <a href="/api/editor/market/history" target="_blank" rel="noopener" className="link">
            {t("marketHistory")}
          </a>
        </p>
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
          <section>
            <h3 className="mb-1.5">{t("accounts")}</h3>
            <RuledList>
              <RuledRow label={t("total")}>{format.number(stats.accounts.total)}</RuledRow>
              <RuledRow label={t("newToday")}>{format.number(stats.accounts.newToday)}</RuledRow>
              <RuledRow label={t("newThisWeek")}>{format.number(stats.accounts.newThisWeek)}</RuledRow>
              <RuledRow label={t("activeThisWeek")}>{format.number(stats.accounts.activeThisWeek)}</RuledRow>
              <RuledRow label={t("withPlanet")}>{format.number(stats.accounts.withPlanet)}</RuledRow>
              <RuledRow label={t("roles")}>
                {ROLES.map((role) => `${e(`role.${role}`)} ${format.number(stats.accounts.byRole[role] ?? 0)}`).join(" · ")}
              </RuledRow>
            </RuledList>
          </section>
          <section>
            <h3 className="mb-1.5">{t("activity")}</h3>
            <RuledList>
              <RuledRow label={t("sessions")}>{format.number(stats.sessions)}</RuledRow>
              <RuledRow label={t("push")}>{format.number(stats.pushSubscriptions)}</RuledRow>
              <RuledRow label={t("pending")}>{format.number(stats.edits.pending)}</RuledRow>
              <RuledRow label={t("byPeople")}>{format.number(stats.edits.byPeople)}</RuledRow>
            </RuledList>
          </section>
          <section>
            <h3 className="mb-1.5">{t("signups")}</h3>
            {stats.signups.length === 0 ? (
              <p className="text-small text-muted">{t("noSignups")}</p>
            ) : (
              <table className="w-full text-left text-small">
                <thead>
                  <tr className="border-b-2 border-line-strong font-display">
                    <th scope="col" className="py-1.5 pr-3">
                      {t("day")}
                    </th>
                    <th scope="col" className="py-1.5 text-right">
                      {t("count")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {stats.signups.map((row) => (
                    <tr key={row.date} className="border-b-2 border-dashed border-rule">
                      <td className="py-1.5 pr-3">{day(row.date)}</td>
                      <td className="py-1.5 text-right font-bold tabular-nums">{format.number(row.count)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <section>
            <h3 className="mb-1.5">{t("visits")}</h3>
            <RuledList>
              <RuledRow label={t("viewsToday")}>{format.number(stats.insights.views.today)}</RuledRow>
              <RuledRow label={t("viewsWeek")}>{format.number(stats.insights.views.week)}</RuledRow>
            </RuledList>
            <CountTable
              caption={t("viewsByDay")}
              head={[t("day"), t("views")]}
              rows={stats.insights.views.byDay.map((row) => [day(row.date), format.number(row.count)])}
              empty={t("noViews")}
            />
            <CountTable
              caption={t("topPages")}
              head={[t("page"), t("views")]}
              rows={stats.insights.pages.map((row) => [
                <a key={row.path} href={row.path} className="link break-all">
                  {row.path}
                </a>,
                format.number(row.views),
              ])}
              empty={t("noViews")}
            />
            <CountTable
              caption={t("languages")}
              head={[t("language"), t("views")]}
              rows={stats.insights.languages.map((row) => [row.lang, format.number(row.views)])}
              empty={t("noViews")}
            />
          </section>
          <section>
            <h3 className="mb-1.5">{t("searches")}</h3>
            <RuledList>
              <RuledRow label={t("searchesWeek")}>{format.number(stats.insights.searches.week)}</RuledRow>
            </RuledList>
            <CountTable
              caption={t("topSearches")}
              head={[t("query"), t("searched"), t("picked"), t("cameUpEmpty")]}
              rows={stats.insights.searches.top.map(searchRow)}
              empty={t("noSearches")}
            />
            <CountTable
              caption={t("emptySearches")}
              head={[t("query"), t("searched"), t("picked"), t("cameUpEmpty")]}
              rows={stats.insights.searches.empty.map(searchRow)}
              empty={t("noSearches")}
            />
            <p className="mt-3 text-fine text-muted">{t("countNote")}</p>
          </section>
          <section>
            <h3 className="mb-1.5">{t("bot")}</h3>
            {stats.discordBot ? (
              <>
                <RuledList>
                  <RuledRow label={t("botServers")}>{format.number(stats.discordBot.servers)}</RuledRow>
                  <RuledRow label={t("botMembers")}>{format.number(stats.discordBot.members)}</RuledRow>
                  <RuledRow label={t("botCommandsDay")}>{format.number(stats.discordBot.commandsDay)}</RuledRow>
                  <RuledRow label={t("botCommandsWeek")}>{format.number(stats.discordBot.commandsWeek)}</RuledRow>
                  <RuledRow label={t("botReported")}>
                    {format.dateTime(new Date(stats.discordBot.reportedAt), {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </RuledRow>
                </RuledList>
                {stats.discordBot.stale && <p className="mt-2 text-small font-bold">{t("botStale")}</p>}
                <CountTable
                  caption={t("botLargest")}
                  head={[t("botServer"), t("botMembers")]}
                  rows={stats.discordBot.largestServers.map((row) => [
                    <span key={row.name} className="break-all">
                      {row.name}
                    </span>,
                    format.number(row.members),
                  ])}
                  empty={t("botNone")}
                />
                <CountTable
                  caption={t("botTopCommands")}
                  head={[t("botCommand"), t("searched")]}
                  rows={stats.discordBot.topCommands.map(([name, count]) => [`/${name}`, format.number(count)])}
                  empty={t("botNone")}
                />
              </>
            ) : (
              <p className="text-small text-muted">{t("botNone")}</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
