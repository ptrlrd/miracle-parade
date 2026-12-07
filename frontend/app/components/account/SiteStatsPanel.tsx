"use client";

import { useEffect, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Button, RuledList, RuledRow } from "@/app/components/ui";
import { editorApi, type Role, type SiteStats } from "@/lib/editor-api";

const ROLES: readonly Role[] = ["admin", "editor", "member"];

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

  return (
    <div className="flex max-w-[44rem] flex-col gap-4">
      <div>
        <h2>{t("title")}</h2>
        <p className="mt-1 text-small text-muted">{t("lead")}</p>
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
        </>
      )}
    </div>
  );
}
