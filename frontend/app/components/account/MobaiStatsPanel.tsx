"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { editorApi, type SiteStats } from "@/lib/editor-api";
import { AdminGrid, ChartPanel, Figures, RankChart } from "./AdminCharts";

export function MobaiStatsPanel() {
  const t = useTranslations("account.admin");
  const format = useSiteFormatter();
  const [stats, setStats] = useState<SiteStats | "failed" | null>(null);

  useEffect(() => {
    let current = true;
    editorApi
      .siteStats()
      .then((found) => {
        if (current) setStats(found);
      })
      .catch(() => {
        if (current) setStats("failed");
      });
    return () => {
      current = false;
    };
  }, []);

  const bot = stats && stats !== "failed" ? stats.discordBot : null;

  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2>{t("bot")}</h2>
        {bot && (
          <p className="mt-1 text-small text-muted">
            {t("botReported")}{" "}
            {format.dateTime(new Date(bot.reportedAt), {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </p>
        )}
      </div>
      {stats === null && <p role="status">{t("loading")}</p>}
      {stats === "failed" && <p role="alert">{t("failed")}</p>}
      {stats && stats !== "failed" && !bot && (
        <p className="text-small text-muted">{t("botNone")}</p>
      )}
      {bot && (
        <>
          {bot.stale && (
            <p
              role="alert"
              className="rounded-tile bg-tag-warning px-4 py-3 text-small font-bold text-tag-warning-ink"
            >
              {t("botStale")}
            </p>
          )}
          <Figures
            items={[
              [t("botServers"), format.number(bot.servers)],
              [t("botMembers"), format.number(bot.members)],
              [t("botCommandsDay"), format.number(bot.commandsDay)],
              [t("botCommandsWeek"), format.number(bot.commandsWeek)],
            ]}
          />
          <AdminGrid>
            <ChartPanel title={t("botTopCommands")}>
              <RankChart
                rows={bot.topCommands.map(([name, count]) => ({
                  key: name,
                  label: `/${name}`,
                  value: count,
                }))}
                empty={t("botNone")}
              />
            </ChartPanel>
            <ChartPanel title={t("botLargest")}>
              <RankChart
                rows={bot.largestServers.map((row) => ({
                  key: row.name,
                  label: row.name,
                  value: row.members,
                }))}
                empty={t("botNone")}
              />
            </ChartPanel>
          </AdminGrid>
        </>
      )}
    </section>
  );
}
