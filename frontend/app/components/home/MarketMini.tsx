"use client";

import { useEffect, useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useServer } from "@/app/components/server/server-store";
import { IconTile } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import type { GameServer } from "@/lib/daily-reset";
import { editorApi, type MarketBoardData } from "@/lib/editor-api";
import { localize } from "@/lib/localize";
import { cropArt, marketItemHref } from "@/lib/market-board";
import { usePhoneLayout } from "./phone-layout";

const ROWS = 3;
export default function MarketMini() {
  const hs = useTranslations("home");
  const mt = useTranslations("marketBoard");
  const pt = useTranslations("profit");
  const format = useFormatter();
  const locale = useLocale() as Locale;
  const server = useServer();
  const phone = usePhoneLayout();
  const [loaded, setLoaded] = useState<{ server: GameServer; data: MarketBoardData | null } | null>(
    null,
  );

  useEffect(() => {
    if (!phone) return;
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
  }, [phone, server, locale]);

  const settled = loaded !== null && loaded.server === server;
  const crops = settled ? (loaded.data?.crops ?? []).slice(0, ROWS) : [];

  return (
    <div aria-live="polite" aria-busy={!settled} className="min-w-0">
      {!settled ? (
        <p className="text-fine text-muted">{mt("board.loading")}</p>
      ) : crops.length === 0 ? (
        <p className="text-small">{loaded.data ? hs("marketEmpty") : mt("board.unreachable")}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {crops.map((crop) => (
            <li key={crop.id}>
              <Link
                href={marketItemHref("crops", crop.id, server)}
                className="group/row flex min-h-10 items-center gap-2.5 rounded-ctl text-ink"
              >
                <IconTile entity={cropArt(crop)} size="sm" />
                <span className="min-w-0 flex-1 truncate font-extrabold group-hover/row:underline">
                  {localize(crop.name, locale)}
                </span>
                <span className="flex-none font-extrabold tabular-nums">
                  {pt("amount", { amount: format.number(crop.best), currency: pt("dough") })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
