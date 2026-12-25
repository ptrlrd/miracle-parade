"use client";

import { Fragment, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { buttonClasses, chipClasses } from "@/app/components/ui/Button";
import { cn } from "@/lib/cn";
import {
  ASK_LOG_ENTRIES,
  ASK_LOG_KINDS,
  ASK_LOG_RANGES,
  ASK_LOG_VIAS,
  ASK_REPORTS_CHANGED,
  askLogCsvHref,
  editorApi,
  type AskLogBoard,
  type AskLogFilters,
  type AskLogGroup,
  type AskLogRow,
  type AskLogSource,
} from "@/lib/editor-api";
import { RuledList, RuledRow } from "@/app/components/ui";
import { AdminGrid, ChartPanel, ColumnChart, dayColumns, Figures, ShareChart } from "./AdminCharts";
import { AskStickersSent } from "./AskStickersSent";

const HEADINGS = {
  site: { title: "title", lead: "lead" },
  overlay: { title: "overlayTitle", lead: "overlayLead" },
  discord: { title: "mobaiTitle", lead: "mobaiLead" },
} as const;
const CELL = "border-b border-line px-2 py-1 align-top";
const HEAD = "border-b-2 border-line px-2 py-1 text-left font-extrabold";
const FIELD =
  "min-h-10 rounded-ctl border border-line-strong bg-paper px-2.5 text-small text-ink hover:border-line-strong";

export function AskLogPanel({ source = "site" }: { source?: AskLogSource }) {
  const t = useTranslations("account.askLog");
  const format = useSiteFormatter();
  const discord = source === "discord";
  const [filters, setFilters] = useState<AskLogFilters>({
    days: 7,
    q: "",
    kind: "",
    via: "",
    lang: "",
    source,
    offset: 0,
  });
  const [typed, setTyped] = useState("");
  const [board, setBoard] = useState<AskLogBoard | "failed" | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [chat, setChat] = useState<{ id: string; rows: AskLogRow[] } | null>(null);
  const [showHandled, setShowHandled] = useState(false);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    let current = true;
    editorApi
      .askLog(filters)
      .then((found) => {
        if (current) setBoard(found);
      })
      .catch(() => {
        if (current) setBoard("failed");
      });
    return () => {
      current = false;
    };
  }, [filters, reloads]);

  const change = (next: Partial<AskLogFilters>) => setFilters((now) => ({ ...now, offset: 0, ...next }));
  const when = (at: string) =>
    format.dateTime(new Date(at), { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const time = (ms: number | null) => (ms === null ? t("none") : t("ms", { ms: format.number(ms) }));

  function showChat(id: string) {
    editorApi
      .askLogChat(id)
      .then((found) => setChat({ id, rows: found.rows }))
      .catch(() => setChat({ id, rows: [] }));
  }

  function setHandled(id: string, handled: boolean) {
    editorApi
      .askReportHandled(id, handled)
      .then(() => {
        setReloads((count) => count + 1);
        window.dispatchEvent(new Event(ASK_REPORTS_CHANGED));
      })
      .catch(() => setReloads((count) => count + 1));
  }

  const report = (row: AskLogRow) => (
    <li key={row.id} className="flex flex-col gap-1.5 rounded-ctl bg-panel px-3 py-2">
      <p className="font-extrabold break-words">{row.question}</p>
      {row.answer && <p className="break-words whitespace-pre-line">{row.answer}</p>}
      {row.sources.length > 0 && <p className="break-all text-muted">{row.sources.join(" · ")}</p>}
      <p className="break-words">
        <span className="rounded-ctl bg-panel-edge px-2 text-fine leading-5 font-extrabold">
          {row.reportReason ? t(`reason.${row.reportReason as "wrong"}`) : t("noReason")}
        </span>{" "}
        {row.reportNote}
      </p>
      <p className="text-fine text-muted">
        {[
          row.reportedAt ? t("reportedAt", { time: when(row.reportedAt) }) : null,
          row.handledAt ? t("handledAt", { time: when(row.handledAt) }) : null,
          row.locale,
          t(`kind.${row.kind}`),
          t(`via.${row.via}`),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <button
        type="button"
        onClick={() => setHandled(row.id, row.handledAt === null)}
        className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "self-start")}
      >
        {row.handledAt === null ? t("handle") : t("reopen")}
      </button>
    </li>
  );

  const groups = (rows: AskLogGroup[], empty: string) =>
    rows.length === 0 ? (
      <p className="rounded-ctl bg-panel px-3 py-3 text-small text-muted">{empty}</p>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] border-collapse text-small tabular-nums">
          <thead>
            <tr>
              {[t("cols.question"), t("cols.locale"), t("cols.count"), t("cols.what"), t("cols.last")].map((head) => (
                <th key={head} scope="col" className={HEAD}>
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.locale}:${row.question}`}>
                <td className={cn(CELL, "break-words")}>{row.question}</td>
                <td className={CELL}>{row.locale}</td>
                <td className={CELL}>{format.number(row.count)}</td>
                <td className={CELL}>
                  {[
                    ...Object.entries(row.kinds).map(([kind, count]) => `${t(`kind.${kind as "answer"}`)} ${count}`),
                    ...ASK_LOG_VIAS.filter((via) => row.via[via] > 0).map((via) => `${t(`via.${via}`)} ${row.via[via]}`),
                    ...(row.lowestScore === null ? [] : [t("score", { score: format.number(Math.round(row.lowestScore)) })]),
                  ].join(" · ")}
                </td>
                <td className={CELL}>{when(row.last)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );

  const exchange = (row: AskLogRow) => (
    <div className="flex flex-col gap-1.5 rounded-ctl bg-panel px-3 py-2">
      <p className="font-extrabold break-words">{row.question || t("supportTap")}</p>
      {row.answer && <p className="break-words whitespace-pre-line">{row.answer}</p>}
      {row.sources.length > 0 && <p className="break-all text-muted">{row.sources.join(" · ")}</p>}
      <p className="text-fine text-muted">
        {[
          when(row.at),
          t(`kind.${row.kind}`),
          t(`via.${row.via}`),
          row.score === null ? null : t("score", { score: format.number(Math.round(row.score)) }),
          t("total", { time: time(row.ms) }),
          row.modelMs === null ? null : t("model", { time: time(row.modelMs) }),
          row.upstreamMs === null ? null : t("upstream", { time: time(row.upstreamMs) }),
          row.reasoningTokens === null ? null : t("reasoning", { count: format.number(row.reasoningTokens) }),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
    </div>
  );

  const ready = board && board !== "failed" ? board : null;
  const totals = ready?.totals;

  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2>{t(HEADINGS[source].title)}</h2>
        <p className="mt-1 max-w-[44rem] text-small text-muted">{t(HEADINGS[source].lead)}</p>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("range")}>
        {ASK_LOG_RANGES.map((days) => (
          <button
            key={days}
            type="button"
            aria-pressed={filters.days === days}
            onClick={() => change({ days })}
            className={chipClasses({ pressed: filters.days === days, roomy: true })}
          >
            {t(`ranges.${days}`)}
          </button>
        ))}
      </div>
      {board === null && <p role="status">{t("loading")}</p>}
      {board === "failed" && <p role="alert">{t("failed")}</p>}
      {ready && totals && (
        <>
          <div className="flex flex-col gap-2">
            <h3 className="flex items-center gap-2">
              {t("reported")}
              {ready.reported.length > 0 && (
                <span className="rounded-ctl bg-action px-2 font-sans text-fine leading-5 font-extrabold text-action-ink tabular-nums">
                  {ready.reported.length}
                </span>
              )}
            </h3>
            <p className="max-w-[44rem] text-small text-muted">{t("reportedLead")}</p>
            {ready.reported.length === 0 ? (
              <p className="rounded-ctl bg-panel px-3 py-3 text-small text-muted">{t("reportedEmpty")}</p>
            ) : (
              <ul className="flex flex-col gap-2 text-small">{ready.reported.map(report)}</ul>
            )}
            {ready.handled.length > 0 && (
              <button
                type="button"
                aria-expanded={showHandled}
                onClick={() => setShowHandled(!showHandled)}
                className={cn(buttonClasses({ variant: "quiet", size: "sm" }), "self-start")}
              >
                {showHandled ? t("hideHandled") : t("showHandled", { count: ready.handled.length })}
              </button>
            )}
            {showHandled && <ul className="flex flex-col gap-2 text-small">{ready.handled.map(report)}</ul>}
          </div>
          <Figures
            items={[
              [t("totals.questions"), format.number(totals.questions)],
              [t("totals.chats"), format.number(totals.chats)],
              [t("totals.modelCalls"), format.number(totals.modelCalls)],
              [t("totals.support"), format.number(totals.support)],
              [t("totals.median"), time(totals.medianMs)],
              [t("totals.slowest"), time(totals.slowestMs)],
            ]}
          />
          <AdminGrid>
            <ChartPanel title={t("charts.byDay")} wide>
              <ColumnChart
                columns={dayColumns(
                  totals.byDay.map((row) => ({ date: row.date, value: row.questions, part: row.model })),
                  (date) =>
                    format.dateTime(new Date(`${date}T00:00:00Z`), { month: "short", day: "numeric", timeZone: "UTC" }),
                )}
                summary={t("charts.byDay")}
                valueLabel={t("totals.questions")}
                partLabel={t("charts.byModel")}
                empty={t("empty")}
              />
            </ChartPanel>
            <ChartPanel title={t("charts.outcomes")}>
              <ShareChart
                parts={ASK_LOG_KINDS.filter((kind) => kind !== "support").map((kind) => ({
                  key: kind,
                  label: t(`kind.${kind}`),
                  value: totals.kind[kind] ?? 0,
                }))}
                summary={t("charts.outcomes")}
                empty={t("empty")}
              />
            </ChartPanel>
            <ChartPanel title={t("charts.via")}>
              <ShareChart
                parts={ASK_LOG_VIAS.map((via) => ({ key: via, label: t(`via.${via}`), value: totals.via[via] }))}
                summary={t("charts.via")}
                empty={t("empty")}
              />
            </ChartPanel>
            {discord && (
              <ChartPanel title={t("charts.entries")}>
                <ShareChart
                  parts={ASK_LOG_ENTRIES.map((entry) => ({
                    key: entry,
                    label: t(`entry.${entry}`),
                    value: totals.entries[entry],
                  }))}
                  summary={t("charts.entries")}
                  empty={t("empty")}
                />
              </ChartPanel>
            )}
            <ChartPanel title={t("charts.speed")}>
              <RuledList>
                <RuledRow label={t("totals.medianModel")}>{time(totals.medianModelMs)}</RuledRow>
                <RuledRow label={t("totals.medianUpstream")}>{time(totals.medianUpstreamMs)}</RuledRow>
                <RuledRow label={t("totals.medianOwn")}>{time(totals.medianOwnMs)}</RuledRow>
                <RuledRow label={t("totals.reasoning")}>{format.number(totals.reasoningTokens)}</RuledRow>
              </RuledList>
            </ChartPanel>
          </AdminGrid>

          {source === "site" && <AskStickersSent days={filters.days} />}

          <ChartPanel title={t("gaps")} note={t("gapsLead", { score: ready.lowScore })}>
            {groups(ready.gaps, t("gapsEmpty"))}
          </ChartPanel>
          <ChartPanel title={t("mostAsked")}>{groups(ready.mostAsked, t("empty"))}</ChartPanel>

          <div className="flex flex-col gap-2">
            <h3>{t("recent")}</h3>
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                change({ q: typed.trim() });
              }}
            >
              <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-fine font-extrabold">
                {t("search")}
                <input value={typed} maxLength={100} onChange={(event) => setTyped(event.target.value)} className={FIELD} />
              </label>
              <label className="flex flex-col gap-1 text-fine font-extrabold">
                {t("cols.kind")}
                <select value={filters.kind} onChange={(event) => change({ kind: event.target.value })} className={FIELD}>
                  <option value="">{t("any")}</option>
                  {ASK_LOG_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {t(`kind.${kind}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-fine font-extrabold">
                {t("cols.via")}
                <select value={filters.via} onChange={(event) => change({ via: event.target.value })} className={FIELD}>
                  <option value="">{t("any")}</option>
                  {ASK_LOG_VIAS.map((via) => (
                    <option key={via} value={via}>
                      {t(`via.${via}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-fine font-extrabold">
                {t("cols.locale")}
                <select value={filters.lang} onChange={(event) => change({ lang: event.target.value })} className={FIELD}>
                  <option value="">{t("any")}</option>
                  {ready.locales.map((locale) => (
                    <option key={locale} value={locale}>
                      {locale}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-h-10 items-center gap-2 text-fine font-extrabold">
                <input
                  type="checkbox"
                  checked={filters.reported === true}
                  onChange={(event) => change({ reported: event.target.checked })}
                />
                {t("reportedOnly")}
              </label>
              <button type="submit" className={buttonClasses({ size: "sm" })}>
                {t("apply")}
              </button>
              <a href={askLogCsvHref(filters)} className={buttonClasses({ variant: "secondary", size: "sm" })}>
                {t("csv")}
              </a>
            </form>
            {ready.recent.length === 0 ? (
              <p className="rounded-ctl bg-panel px-3 py-3 text-small text-muted">{t("empty")}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[36rem] border-collapse text-small tabular-nums">
                  <thead>
                    <tr>
                      {[
                        t("cols.time"),
                        t("cols.question"),
                        t("cols.locale"),
                        ...(discord ? [t("cols.entry")] : []),
                        t("cols.kind"),
                        t("cols.via"),
                        t("cols.ms"),
                      ].map(
                        (head) => (
                          <th key={head} scope="col" className={HEAD}>
                            {head}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {ready.recent.map((row) => (
                      <Fragment key={row.id}>
                        <tr>
                          <td className={cn(CELL, "whitespace-nowrap")}>{when(row.at)}</td>
                          <td className={cn(CELL, "break-words")}>
                            <button
                              type="button"
                              aria-expanded={open === row.id}
                              onClick={() => {
                                setOpen(open === row.id ? null : row.id);
                                setChat(null);
                              }}
                              className="link cursor-pointer text-left font-bold"
                            >
                              {row.question || t("supportTap")}
                            </button>
                          </td>
                          <td className={CELL}>{row.locale}</td>
                          {discord && (
                            <td className={CELL}>
                              {row.entry && (
                                <span className="rounded-ctl bg-panel-edge px-2 text-fine leading-5 font-extrabold whitespace-nowrap">
                                  {t(`entry.${row.entry}`)}
                                </span>
                              )}
                            </td>
                          )}
                          <td className={CELL}>{t(`kind.${row.kind}`)}</td>
                          <td className={CELL}>{t(`via.${row.via}`)}</td>
                          <td className={CELL}>{time(row.ms)}</td>
                        </tr>
                        {open === row.id && (
                          <tr>
                            <td colSpan={discord ? 7 : 6} className="border-b border-line px-2 py-2">
                              <div className="flex flex-col gap-2">
                                {chat?.id === row.chat && chat.rows.length > 0
                                  ? chat.rows.map((turn) => <Fragment key={turn.id}>{exchange(turn)}</Fragment>)
                                  : exchange(row)}
                                {row.chat && chat?.id !== row.chat && (
                                  <button
                                    type="button"
                                    onClick={() => showChat(row.chat as string)}
                                    className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "self-start")}
                                  >
                                    {t("wholeChat")}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex gap-2">
              {filters.offset > 0 && (
                <button
                  type="button"
                  onClick={() => setFilters((now) => ({ ...now, offset: Math.max(0, now.offset - 50) }))}
                  className={buttonClasses({ variant: "secondary", size: "sm" })}
                >
                  {t("newer")}
                </button>
              )}
              {ready.more && (
                <button
                  type="button"
                  onClick={() => setFilters((now) => ({ ...now, offset: now.offset + 50 }))}
                  className={buttonClasses({ variant: "secondary", size: "sm" })}
                >
                  {t("older")}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
