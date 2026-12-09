"use client";

import { useEffect, useMemo, useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { ServerPicker } from "@/app/components/server/ServerPicker";
import { useServer } from "@/app/components/server/server-store";
import { MarketSearch } from "@/app/components/tools/MarketSearch";
import { IconTile } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link, useRouter } from "@/i18n/navigation";
import type { GameServer } from "@/lib/daily-reset";
import { editorApi, type MarketBoardData } from "@/lib/editor-api";
import { localize } from "@/lib/localize";
import {
  MARKET_PATH,
  MARKET_SHARE_HREF,
  buildMarketSearch,
  cropArt,
  marketItemHref,
  marketSearchHref,
  type MarketView,
} from "@/lib/market-board";
import type { EntityKind, Localized } from "@/types/game-data";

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
  view: MarketView;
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
                  <span className="block truncate text-fine font-extrabold group-hover/row:underline">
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

export default function MarketToday({ active }: { active: boolean }) {
  const hs = useTranslations("home");
  const mt = useTranslations("marketBoard");
  const pt = useTranslations("profit");
  const format = useFormatter();
  const locale = useLocale() as Locale;
  const server = useServer();
  const [loaded, setLoaded] = useState<{
    server: GameServer;
    data: MarketBoardData | null;
  } | null>(null);

  useEffect(() => {
    if (!active) return;
    let current = true;
    editorApi
      .marketBoard(server, locale)
      .then((data) => {
        if (current) setLoaded({ server, data });
      })
      .catch(() => {
        if (current) setLoaded({ server, data: null });
      });
    return () => {
      current = false;
    };
  }, [active, server, locale]);

  const settled = loaded !== null && loaded.server === server;
  const data = settled ? loaded.data : null;
  const crops: Row[] = (data?.crops ?? []).slice(0, ROWS).map((entry) => ({
    id: entry.id,
    name: entry.name,
    art: cropArt(entry),
    note: pt("amount", { amount: format.number(entry.best), currency: pt("dough") }),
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
  const nothing = crops.length === 0 && goods.length === 0;
  const router = useRouter();
  const searchIndex = useMemo(
    () => buildMarketSearch({ crops: data?.crops ?? [], goods: data?.shop ?? [], locale }),
    [data, locale],
  );
  const money = (amount: number) =>
    pt("amount", { amount: format.number(amount), currency: pt("dough") });

  return (
    <>
      <p className="sr-only">{hs("marketLead")}</p>
      <ServerPicker className="mt-1 flex items-center" />
      <div className="mt-2">
        <MarketSearch
          compact
          index={searchIndex}
          money={money}
          onChoose={(hit) => router.push(marketItemHref(hit.view, hit.id, server))}
          footer={(query) => (
            <p className="border-t-2 border-line px-1.5 pt-2 pb-1 text-fine">
              <Link href={marketSearchHref(query, server)} className="link font-extrabold">
                {mt("search.everything")}
              </Link>
            </p>
          )}
        />
      </div>
      <div aria-live="polite" aria-busy={!settled} className="mt-2.5 min-h-[10.5rem]">
        {!settled ? (
          <p className="text-fine text-muted">{mt("board.loading")}</p>
        ) : nothing ? (
          <p className="text-small">{data ? hs("marketEmpty") : mt("board.unreachable")}</p>
        ) : (
          <div className="grid grid-cols-2 gap-x-2.5">
            <Column title={mt("views.crops")} view="crops" server={server} rows={crops} />
            <Column title={mt("views.goods")} view="goods" server={server} rows={goods} />
          </div>
        )}
      </div>
      <p className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-small font-extrabold">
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
