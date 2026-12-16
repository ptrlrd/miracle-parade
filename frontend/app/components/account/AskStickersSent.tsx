"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { isSentSticker, stickerUrl } from "@/lib/ask-chat";
import {
  editorApi,
  type AskLogFilters,
  type AskStickersSent as Sent,
} from "@/lib/editor-api";

export function AskStickersSent({ days }: { days: AskLogFilters["days"] }) {
  const t = useTranslations("account.askLog");
  const names = useTranslations("askSite.stickerNames");
  const format = useSiteFormatter();
  const [sent, setSent] = useState<Sent | "failed" | null>(null);

  useEffect(() => {
    let current = true;
    editorApi
      .askStickersSent(days)
      .then((found) => {
        if (current) setSent(found);
      })
      .catch(() => {
        if (current) setSent("failed");
      });
    return () => {
      current = false;
    };
  }, [days]);

  return (
    <div className="flex flex-col gap-2">
      <h3>{t("stickers")}</h3>
      {sent === null && <p role="status">{t("loading")}</p>}
      {sent === "failed" && <p role="alert">{t("stickersFailed")}</p>}
      {sent && sent !== "failed" && (
        <>
          <p className="text-small tabular-nums">
            {t("stickersTotal", { count: format.number(sent.total) })}
          </p>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {sent.bySticker
              .filter((row) => isSentSticker(row.sticker))
              .map((row) => (
                <li
                  key={row.sticker}
                  className="flex items-center gap-2 rounded-ctl bg-panel px-2 py-1.5"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={stickerUrl(row.sticker)}
                    alt=""
                    width={32}
                    height={32}
                    loading="lazy"
                    decoding="async"
                    className="size-8 flex-none object-contain"
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-fine text-muted">
                      {isSentSticker(row.sticker)
                        ? names(row.sticker)
                        : row.sticker}
                    </span>
                    <span className="font-display text-lead leading-tight font-extrabold tabular-nums">
                      {format.number(row.count)}
                    </span>
                  </span>
                </li>
              ))}
          </ul>
        </>
      )}
    </div>
  );
}
