"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { SettingRow } from "@/app/components/account/SettingRow";
import type { Locale } from "@/i18n/locales";
import { getPathname } from "@/i18n/navigation";
import { editorApi } from "@/lib/editor-api";
import { shownInSettings, type HoyolabStatus } from "@/lib/hoyolab";
import { HOYOLAB_PATH } from "@/lib/private-paths";

export function HoyolabSettingRow({ status }: { status: HoyolabStatus | null }) {
  const t = useTranslations("account.settings");
  const locale = useLocale() as Locale;
  if (!shownInSettings(status)) return null;
  return (
    <SettingRow label={t("hoyolabTitle")} description={t("hoyolabLead")}>
      <a href={getPathname({ href: HOYOLAB_PATH, locale })} className="link inline-flex min-h-11 items-center font-bold">
        {status?.link ? t("hoyolabManage") : t("hoyolabOpen")}
      </a>
    </SettingRow>
  );
}

export function HoyolabRow() {
  const [status, setStatus] = useState<HoyolabStatus | null>(null);

  useEffect(() => {
    let current = true;
    editorApi
      .hoyolabStatus()
      .then((found) => {
        if (current) setStatus(found);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, []);

  return <HoyolabSettingRow status={status} />;
}
