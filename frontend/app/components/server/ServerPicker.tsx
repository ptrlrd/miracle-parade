"use client";

import { useTranslations } from "next-intl";
import { Select } from "@/app/components/ui/Field";
import { isServer, SERVERS } from "@/lib/daily-reset";
import { setServer, useServer } from "./server-store";

export function ServerPicker({ className }: { className?: string }) {
  const t = useTranslations("server");
  const server = useServer();
  return (
    <label className={className}>
      <span className="mr-1.5 text-fine text-muted">{t("label")}</span>
      <Select
        compact
        value={server}
        onChange={(event) => {
          if (isServer(event.target.value)) setServer(event.target.value);
        }}
      >
        {SERVERS.map((id) => (
          <option key={id} value={id}>
            {t(`names.${id}`)}
          </option>
        ))}
      </Select>
    </label>
  );
}
