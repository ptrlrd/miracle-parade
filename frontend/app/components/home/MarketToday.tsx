"use client";

import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { ServerPicker } from "@/app/components/server/ServerPicker";
import { IconTile } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import type { GameServer } from "@/lib/daily-reset";
import { localize } from "@/lib/localize";
import { MARKET_PATH, MARKET_SHARE_HREF, cropArt, headlinePrice, marketItemHref, type MarketItemView } from "@/lib/market-board";
import type { EntityKind, Localized } from "@/types/game-data";
import type { MarketToday as MarketState } from "./market-data";

const ROWS = 3;

interface Row {
  id: string;
  name: Localized;
  art?: { id: string; kind: EntityKind; icon?: string };
  note: string;
}

function Column({
  title,
  view,
  server,
  rows,
}: {
  title: string;
  view: MarketItemView;
  server: GameServer;
  rows: Row[];
}) {
  const hs = useTranslations("home");
  const locale = useLocale() as Locale;
  return (
    <div className="min-w-0">
      <h3 className="text-fine font-extrabold text-muted">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-1 text-fine text-muted">{hs("marketNone")}</p>
      ) : (
        <ul className="mt-1 flex flex-col gap-1">
          {rows.map((row) => (
            <li key={row.id}>
              <Link
                href={marketItemHref(view, row.id, server)}
                className="group/row flex h-11 items-center gap-1.5 rounded-ctl text-ink"
              >
                <IconTile entity={row.art} size="sm" />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="line-clamp-2 block text-fine font-extrabold break-words group-hover/row:underline">
                    {localize(row.name, locale)}
                  </span>
                  <span className="block truncate text-micro text-muted tabular-nums">
                    {row.note}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function MarketToday({ market }: { market: MarketState }) {
  const hs = useTranslations("home");
  const hi = useTranslations("homeIntro");
  const mt = useTranslations("marketBoard");
  const pt = useTranslations("profit");
  const format = useSiteFormatter();
  const { server, status, data } = market;

  const money = (amount: number) =>
    pt("amount", { amount: format.number(amount), currency: pt("dough") });
  const headlineNote = (price: number | null) => (price === null ? "" : money(price));
  const crops: Row[] = (data?.crops ?? []).slice(0, ROWS).map((entry) => ({
    id: entry.id,
    name: entry.name,
    art: cropArt(entry),
    note: headlineNote(headlinePrice(entry)),
  }));
  const goods: Row[] = (data?.shop ?? []).slice(0, ROWS).map((entry) => ({
    id: entry.id,
    name: entry.name,
    art: { id: entry.id, kind: entry.kind, ...(entry.icon ? { icon: entry.icon } : {}) },
    note:
      entry.best === null
        ? mt("board.planets", { count: entry.planets })
        : mt("board.from", { price: money(entry.best) }),
  }));

  return (
    <>
      <p className="sr-only">{hs("marketLead")}</p>
      <ServerPicker className="mt-1 flex items-center" />
      <div aria-live="polite" aria-busy={status === "loading"} className="mt-2.5 min-h-[10.25rem]">
        {status === "loading" ? (
          <p className="text-fine text-muted">
            {hi.rich("marketPending", {
              link: (chunks: ReactNode) => (
                <Link href={MARKET_PATH} className="link">
                  {chunks}
                </Link>
              ),
            })}
          </p>
        ) : status === "posted" ? (
          <div className="grid grid-cols-2 gap-x-2.5">
            <Column title={mt("views.crops")} view="crops" server={server} rows={crops} />
            <Column title={mt("views.goods")} view="goods" server={server} rows={goods} />
          </div>
        ) : (
          <p className="text-small">{status === "empty" ? hs("marketEmpty") : mt("board.unreachable")}</p>
        )}
      </div>
      <p className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-small font-extrabold">
        <Link href={MARKET_PATH} className="link">
          {hs("seeAll")}
        </Link>
        <Link href={MARKET_SHARE_HREF} className="link">
          {mt("share.open")}
        </Link>
      </p>
    </>
  );
}
