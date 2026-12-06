"use client";

import { useTranslations } from "next-intl";
import { isServer, SERVERS } from "@/lib/daily-reset";
import { setServer, useServer } from "./server-store";

export function ServerPicker({ className }: { className?: string }) {
  const t = useTranslations("server");
  const server = useServer();
  return (
    <label className={className}>
      <span className="mr-1.5 text-fine text-muted">{t("label")}</span>
      <select
        value={server}
        onChange={(event) => {
          if (isServer(event.target.value)) setServer(event.target.value);
        }}
        className="cursor-pointer rounded-full border-2 border-line bg-paper px-2.5 py-1 text-fine font-bold text-ink hover:border-line-strong"
      >
        {SERVERS.map((id) => (
          <option key={id} value={id}>
            {t(`names.${id}`)}
          </option>
        ))}
      </select>
    </label>
  );
}
