"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { MarketReportsPanel } from "@/app/components/tools/MarketReport";
import { VisitorPassportsPanel } from "./VisitorPassportsPanel";
import { Segmented } from "@/app/components/ui/Segmented";
import { Button, Select } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { SERVERS, type GameServer } from "@/lib/daily-reset";
import { editorApi } from "@/lib/editor-api";
import { localize } from "@/lib/localize";
import {
  DASHBOARD_RANGES,
  axisTicks,
  dailyTotal,
  dayTickIndexes,
  serverClock,
  timePositions,
  type DashboardRange,
  type MarketDashboard,
  type PricePoint,
} from "@/lib/market-admin";

const SERVER_INK: Record<GameServer, string> = {
  america: "var(--starsea-deep)",
  europe: "var(--recipes-deep)",
  asia: "var(--furniture-deep)",
  tw: "var(--gallery-deep)",
};
const AXIS = "var(--line)";
const LABEL = "var(--sheet-muted)";
const SURFACE = "var(--paper)";
const MARK = "var(--action-deep)";
const LEFT = 38;
const RIGHT = 14;

function useWidth(): [(node: HTMLDivElement | null) => void, number] {
  const [width, setWidth] = useState(0);
  const watcher = useRef<ResizeObserver | null>(null);
  const attach = (node: HTMLDivElement | null) => {
    watcher.current?.disconnect();
    if (!node) return;
    setWidth(Math.floor(node.getBoundingClientRect().width));
    if (typeof ResizeObserver === "undefined") return;
    watcher.current = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    watcher.current.observe(node);
  };
  return [attach, width];
}

function ChartFrame({
  title,
  note,
  table,
  children,
}: {
  title: string;
  note?: string;
  table?: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations("account.market");
  return (
    <section className="flex min-w-0 flex-col gap-2 rounded-ctl border border-line-strong bg-paper p-3 sm:p-4">
      <div>
        <h3 className="text-subhead">{title}</h3>
        {note && <p className="mt-0.5 max-w-measure text-fine text-muted">{note}</p>}
      </div>
      {children}
      {table && (
        <details className="text-fine">
          <summary className="link inline-flex min-h-11 cursor-pointer items-center">{t("showData")}</summary>
          <div className="mt-1 overflow-x-auto">{table}</div>
        </details>
      )}
    </section>
  );
}

function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full min-w-[20rem] border-collapse text-left tabular-nums">
      <thead>
        <tr>
          {head.map((cell) => (
            <th key={cell} scope="col" className="border-b-2 border-line px-2 py-1 font-extrabold">
              {cell}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, at) => (
          <tr key={at}>
            {row.map((cell, column) => (
              <td key={column} className="border-b border-line px-2 py-1">
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PriceChart({
  points,
  server,
  compact = false,
}: {
  points: readonly PricePoint[];
  server: GameServer;
  compact?: boolean;
}) {
  const t = useTranslations("account.market");
  const format = useSiteFormatter();
  const [attach, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const plot = compact ? 104 : 168;
  const strip = 30;
  const top = 10;
  const height = top + plot + 10 + strip + 22;
  const inner = Math.max(width - LEFT - RIGHT, 40);

  const clock = (point: PricePoint) => serverClock(point.window, server);
  const day = (point: PricePoint) =>
    format.dateTime(clock(point), { month: "short", day: "numeric", timeZone: "UTC" });
  const when = (point: PricePoint) =>
    format.dateTime(clock(point), {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "UTC",
    });
  const readout = (point: PricePoint) =>
    t("readout", {
      when: when(point),
      median: format.number(point.median),
      min: point.min,
      max: point.max,
      planets: point.planets,
    });

  if (points.length === 0) {
    return (
      <p ref={attach} className="rounded-ctl bg-panel px-3 py-6 text-center text-small text-muted">
        {t("empty")}
      </p>
    );
  }

  const ticks = axisTicks(Math.min(...points.map((p) => p.min)), Math.max(...points.map((p) => p.max)), compact ? 3 : 4);
  const low = ticks[0];
  const high = ticks[ticks.length - 1];
  const y = (value: number) => top + plot - ((value - low) / (high - low)) * plot;
  const xs = timePositions(
    points.map((p) => p.window),
    inner,
  ).map((x) => LEFT + x);
  const most = Math.max(...points.map((p) => p.planets), 1);
  const stripTop = top + plot + 10;
  const barWidth = Math.max(3, Math.min(14, inner / points.length - 2));
  const shown = active !== null && points[active] ? active : points.length - 1;
  const labelAt = dayTickIndexes(points.map(day), Math.max(2, Math.floor(inner / 64)));
  const band = [
    ...points.map((p, at) => `${xs[at]},${y(p.max)}`),
    ...points.map((p, at) => `${xs[at]},${y(p.min)}`).reverse(),
  ].join(" ");

  return (
    <div ref={attach} className="min-w-0">
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="group"
          aria-label={t("chartLabel")}
          className="block touch-pan-y select-none"
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={LEFT} x2={width - RIGHT} y1={y(tick)} y2={y(tick)} stroke={AXIS} strokeWidth={1} />
              <text x={LEFT - 6} y={y(tick) + 4} textAnchor="end" fontSize={11} fill={LABEL}>
                {format.number(tick)}
              </text>
            </g>
          ))}
          {points.length > 1 ? (
            <>
              <polygon points={band} fill={MARK} opacity={0.14} />
              <polyline
                points={points.map((p, at) => `${xs[at]},${y(p.median)}`).join(" ")}
                fill="none"
                stroke={MARK}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </>
          ) : (
            <line
              x1={xs[0]}
              x2={xs[0]}
              y1={y(points[0].max)}
              y2={y(points[0].min)}
              stroke={MARK}
              strokeWidth={10}
              strokeLinecap="round"
              opacity={0.14}
            />
          )}
          <line x1={LEFT} x2={width - RIGHT} y1={stripTop + strip} y2={stripTop + strip} stroke={AXIS} strokeWidth={1} />
          <text x={LEFT - 6} y={stripTop + 10} textAnchor="end" fontSize={11} fill={LABEL}>
            {most}
          </text>
          {points.map((p, at) => {
            const barHeight = Math.max(2, (p.planets / most) * (strip - 4));
            return (
              <rect
                key={p.window}
                x={xs[at] - barWidth / 2}
                y={stripTop + strip - barHeight}
                width={barWidth}
                height={barHeight}
                rx={Math.min(3, barWidth / 2)}
                fill="var(--line-strong)"
                opacity={at === shown ? 1 : 0.6}
              />
            );
          })}
          <line x1={xs[shown]} x2={xs[shown]} y1={top} y2={stripTop + strip} stroke="var(--line-strong)" strokeWidth={1} />
          {points.map((p, at) => (
            <circle
              key={p.window}
              cx={xs[at]}
              cy={y(p.median)}
              r={at === shown ? 5.5 : points.length > 40 ? 0 : 4}
              fill={MARK}
              stroke={SURFACE}
              strokeWidth={2}
            />
          ))}
          {labelAt.map((at) => (
            <text key={at} x={xs[at]} y={height - 5} textAnchor="middle" fontSize={11} fill={LABEL}>
              {day(points[at])}
            </text>
          ))}
          {points.map((p, at) => {
            const left = at === 0 ? LEFT : (xs[at - 1] + xs[at]) / 2;
            const right = at === points.length - 1 ? width - RIGHT : (xs[at] + xs[at + 1]) / 2;
            return (
              <rect
                key={p.window}
                x={left}
                y={0}
                width={Math.max(right - left, 1)}
                height={height - 22}
                fill="transparent"
                tabIndex={0}
                role="img"
                aria-label={readout(p)}
                onPointerEnter={() => setActive(at)}
                onPointerDown={() => setActive(at)}
                onFocus={() => setActive(at)}
                className="cursor-pointer outline-none focus-visible:stroke-[var(--sheet-ink)] focus-visible:[stroke-width:2]"
              />
            );
          })}
        </svg>
      )}
      <p role="status" className="mt-1 min-h-[2.6em] text-fine font-bold tabular-nums sm:min-h-[1.4em]">
        {readout(points[shown])}
      </p>
      {points.length === 1 && <p className="text-fine text-muted">{t("sparse")}</p>}
    </div>
  );
}

function priceTable(points: readonly PricePoint[], server: GameServer, format: ReturnType<typeof useSiteFormatter>, head: string[]) {
  return (
    <DataTable
      head={head}
      rows={points.map((p) => [
        format.dateTime(serverClock(p.window, server), {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          timeZone: "UTC",
        }),
        p.min,
        format.number(p.median),
        p.max,
        p.planets,
      ])}
    />
  );
}

function DailyChart({ daily }: { daily: MarketDashboard["daily"] }) {
  const t = useTranslations("account.market");
  const serverName = useTranslations("server.names");
  const format = useSiteFormatter();
  const [attach, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const plot = 150;
  const top = 10;
  const height = top + plot + 24;
  const inner = Math.max(width - LEFT - RIGHT, 40);
  const dayLabel = (iso: string) =>
    format.dateTime(new Date(`${iso}T00:00:00Z`), { month: "short", day: "numeric", timeZone: "UTC" });

  if (daily.length === 0) {
    return (
      <p ref={attach} className="rounded-ctl bg-panel px-3 py-6 text-center text-small text-muted">
        {t("emptyDaily")}
      </p>
    );
  }
  const totals = daily.map((entry) => dailyTotal(entry.planets));
  const ticks = axisTicks(0, Math.max(...totals, 1), 4).filter((tick) => Number.isInteger(tick));
  const high = ticks[ticks.length - 1];
  const band = inner / daily.length;
  const barWidth = Math.max(4, Math.min(24, band - 4));
  const y = (value: number) => top + plot - (value / high) * plot;
  const shown = active !== null && daily[active] ? active : daily.length - 1;
  const every = Math.max(1, Math.ceil(daily.length / Math.max(2, Math.floor(inner / 64))));
  const summary = (at: number) =>
    `${dayLabel(daily[at].day)} · ${t("planetsCount", { count: totals[at] })} · ${SERVERS.filter(
      (server) => daily[at].planets[server] > 0,
    )
      .map((server) => `${serverName(server)} ${daily[at].planets[server]}`)
      .join(" · ")}`;

  return (
    <div ref={attach} className="min-w-0">
      <ul className="mb-1 flex flex-wrap gap-x-3 gap-y-1 text-fine">
        {SERVERS.map((server) => (
          <li key={server} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-3 rounded-[3px]" style={{ background: SERVER_INK[server] }} />
            {serverName(server)}
          </li>
        ))}
      </ul>
      {width > 0 && (
        <svg width={width} height={height} role="group" aria-label={t("dailyTitle")} className="block touch-pan-y select-none">
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={LEFT} x2={width - RIGHT} y1={y(tick)} y2={y(tick)} stroke={AXIS} strokeWidth={1} />
              <text x={LEFT - 6} y={y(tick) + 4} textAnchor="end" fontSize={11} fill={LABEL}>
                {tick}
              </text>
            </g>
          ))}
          {daily.map((entry, at) => {
            const x = LEFT + band * at + (band - barWidth) / 2;
            let base = 0;
            const present = SERVERS.filter((server) => entry.planets[server] > 0);
            return (
              <g key={entry.day} opacity={at === shown ? 1 : 0.82}>
                {present.map((server, order) => {
                  const from = y(base);
                  base += entry.planets[server];
                  const to = y(base);
                  const gap = order === 0 ? 0 : 2;
                  const last = order === present.length - 1;
                  return (
                    <rect
                      key={server}
                      x={x}
                      y={to}
                      width={barWidth}
                      height={Math.max(from - to - gap, 1)}
                      rx={last ? Math.min(4, barWidth / 2) : 0}
                      fill={SERVER_INK[server]}
                    />
                  );
                })}
                {at % every === 0 && (
                  <text x={x + barWidth / 2} y={height - 6} textAnchor="middle" fontSize={11} fill={LABEL}>
                    {dayLabel(entry.day)}
                  </text>
                )}
                <rect
                  x={LEFT + band * at}
                  y={0}
                  width={band}
                  height={top + plot}
                  fill="transparent"
                  tabIndex={0}
                  role="img"
                  aria-label={summary(at)}
                  onPointerEnter={() => setActive(at)}
                  onPointerDown={() => setActive(at)}
                  onFocus={() => setActive(at)}
                  className="cursor-pointer outline-none focus-visible:stroke-[var(--sheet-ink)] focus-visible:[stroke-width:2]"
                />
              </g>
            );
          })}
        </svg>
      )}
      <p role="status" className="mt-1 min-h-[2.6em] text-fine font-bold tabular-nums sm:min-h-[1.4em]">
        {summary(shown)}
      </p>
    </div>
  );
}

function StatTile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-ctl border border-line-strong bg-paper p-3">
      <span className="text-fine font-bold text-muted">{label}</span>
      <span className="font-display text-title leading-none font-extrabold tabular-nums">{value}</span>
      {detail && <span className="text-fine text-muted tabular-nums">{detail}</span>}
    </div>
  );
}

export function MarketAdminPanel() {
  const t = useTranslations("account.market");
  const admin = useTranslations("account.admin");
  const fb = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const profit = useTranslations("profit");
  const format = useSiteFormatter();
  const locale = useLocale() as Locale;
  const uid = useId();
  const [server, setServer] = useState<GameServer>("america");
  const [crop, setCrop] = useState("");
  const [days, setDays] = useState<DashboardRange>(30);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; data: MarketDashboard | null } | null>(null);
  const key = `${server}|${crop}|${days}|${attempt}`;

  useEffect(() => {
    let current = true;
    editorApi
      .marketDashboard({ server, crop, days })
      .then((data) => {
        if (current) setLoaded({ key, data });
      })
      .catch(() => {
        if (current) setLoaded({ key, data: null });
      });
    return () => {
      current = false;
    };
  }, [key, server, crop, days]);

  const waiting = loaded?.key !== key;
  const data = loaded?.data ?? null;
  const failed = loaded !== null && !waiting && loaded.data === null;
  const coin = profit("dough");
  const cropName = (id: string | null) => {
    const found = data?.crops.find((each) => each.id === id);
    return found ? localize(found.name, locale) : (id ?? "");
  };
  const head = [t("cols.window"), t("cols.min"), t("cols.median"), t("cols.max"), t("cols.planets")];
  const most = Math.max(...(data?.goods ?? []).map((good) => good.sightings), 1);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2>{t("title")}</h2>
        <p className="mt-1 max-w-measure text-small text-muted">{t("lead")}</p>
      </div>

      <MarketReportsPanel stamp={attempt} onChanged={() => setAttempt((value) => value + 1)} />

      <VisitorPassportsPanel />

      <div className="grid gap-2 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] md:items-end">
        <Segmented
          legend={fb("server")}
          name={`${uid}-server`}
          value={server}
          onChange={setServer}
          options={SERVERS.map((id) => ({ value: id, label: serverName(id) }))}
        />
        <label className="flex min-w-0 flex-col gap-1 text-fine font-bold">
          {t("crop")}
          <Select value={data?.crop ?? crop} onChange={(event) => setCrop(event.target.value)}>
            {(data?.crops ?? []).map((each) => (
              <option key={each.id} value={each.id}>
                {localize(each.name, locale)}
              </option>
            ))}
          </Select>
        </label>
        <Segmented
          legend={t("range")}
          name={`${uid}-range`}
          value={String(days)}
          onChange={(value) => setDays(Number(value) as DashboardRange)}
          options={DASHBOARD_RANGES.map((each) => ({
            value: String(each),
            label: each === 0 ? t("ranges.all") : t("ranges.days", { count: each }),
          }))}
        />
      </div>

      {!loaded && <p role="status">{admin("loading")}</p>}
      {failed && (
        <div className="flex flex-col items-start gap-2">
          <p role="alert">{admin("failed")}</p>
          <Button variant="secondary" size="sm" className="min-h-11" onClick={() => setAttempt(attempt + 1)}>
            {admin("retry")}
          </Button>
        </div>
      )}
      {data && (
        <div aria-busy={waiting} className={cn("flex flex-col gap-4 transition-opacity duration-150", waiting && "opacity-60")}>
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <StatTile
              label={t("tiles.live")}
              value={format.number(dailyTotal(data.headline.live))}
              detail={SERVERS.map((id) => `${serverName(id)} ${data.headline.live[id]}`).join(" · ")}
            />
            <StatTile label={t("tiles.lastDay")} value={format.number(data.headline.planetsLastDay)} />
            <StatTile label={t("tiles.openReports")} value={format.number(data.headline.openReports)} />
            <StatTile label={t("tiles.hidden")} value={format.number(data.headline.hidden)} />
          </div>

          <ChartFrame
            title={t("priceTitle", { crop: cropName(data.crop), server: serverName(data.server), coin })}
            note={t("priceNote")}
            table={data.points.length > 0 ? priceTable(data.points, data.server, format, head) : undefined}
          >
            <PriceChart key={`${data.server}:${data.crop}:${data.days}`} points={data.points} server={data.server} />
          </ChartFrame>

          {data.wanted.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="text-subhead">{t("wantedTitle")}</h3>
              <div className="grid gap-2.5 lg:grid-cols-3">
                {data.wanted.map((entry) => (
                  <ChartFrame
                    key={entry.item}
                    title={cropName(entry.item)}
                    table={
                      entry.points.length > 0
                        ? priceTable(entry.points, data.server, format, head)
                        : undefined
                    }
                  >
                    <PriceChart
                      key={`${data.server}:${entry.item}:${data.days}`}
                      compact
                      points={entry.points}
                      server={data.server}
                    />
                  </ChartFrame>
                ))}
              </div>
            </section>
          )}

          <ChartFrame
            title={t("dailyTitle")}
            note={t("dailyNote")}
            table={
              data.daily.length > 0 ? (
                <DataTable
                  head={[t("cols.day"), ...SERVERS.map((id) => serverName(id)), t("cols.total")]}
                  rows={data.daily.map((entry) => [
                    entry.day,
                    ...SERVERS.map((id) => entry.planets[id]),
                    dailyTotal(entry.planets),
                  ])}
                />
              ) : undefined
            }
          >
            <DailyChart key={data.days} daily={data.daily} />
          </ChartFrame>

          <ChartFrame title={t("goodsTitle", { server: serverName(data.server) })} note={t("goodsNote")}>
            {data.goods.length === 0 ? (
              <p className="rounded-ctl bg-panel px-3 py-6 text-center text-small text-muted">
                {t("emptyGoods")}
              </p>
            ) : (
              <ol className="flex flex-col gap-2">
                {data.goods.map((good) => (
                  <li key={good.item} className="grid gap-x-3 gap-y-0.5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:items-center">
                    <span className="min-w-0 text-small font-extrabold break-words">
                      {localize(good.name, locale)}
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="flex items-center gap-2">
                        <span className="h-3 min-w-1 rounded-r-[4px]" style={{ width: `${(good.sightings / most) * 70}%`, background: MARK }} />
                        <span className="flex-none text-fine font-bold tabular-nums">
                          {t("goodsCount", { count: good.sightings })}
                        </span>
                      </span>
                      <span className="text-fine text-muted tabular-nums">
                        {good.average === null
                          ? t("goodsNoPrice")
                          : t("goodsAverage", { average: format.number(good.average), coin })}
                        {good.catalog !== null && ` · ${t("goodsUsual", { usual: format.number(good.catalog), coin })}`}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </ChartFrame>
        </div>
      )}
    </div>
  );
}
