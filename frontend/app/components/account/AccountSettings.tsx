"use client";

import { useState, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AnalyticsChoice } from "@/app/components/analytics/AnalyticsChoice";
import { useResetReminders } from "@/app/components/daily/use-reset-reminders";
import { Button, Segmented, Select, Tag } from "@/app/components/ui";
import { HTML_LANG, LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/locales";
import { Link, useRouter } from "@/i18n/navigation";
import type { Me } from "@/lib/editor-api";
import { DISCORD_URL } from "@/lib/site";
import { applyLook, DEFAULT_LOOK, readLook, subscribeLook, type Look } from "@/lib/theme";
import { signOut } from "./account-store";
import { OverlaySignIns } from "./OverlaySignIns";
import { SettingGroup, SettingRow } from "./SettingRow";

function LanguageRow() {
  const t = useTranslations("account.settings");
  const nav = useTranslations("nav");
  const locale = useLocale() as Locale;
  const router = useRouter();
  return (
    <SettingRow label={nav("language")} description={t("languageLead")}>
      <Select
        aria-label={nav("language")}
        value={locale}
        className="w-full sm:w-56"
        onChange={(event) => {
          const next = event.target.value as Locale;
          router.replace("/account#settings", { locale: next });
        }}
      >
        {LOCALES.map((code) => (
          <option key={code} value={code} lang={HTML_LANG[code]}>
            {LOCALE_NAMES[code]}
          </option>
        ))}
      </Select>
    </SettingRow>
  );
}

function ThemeRow() {
  const t = useTranslations("account.settings");
  const theme = useTranslations("theme");
  const look = useSyncExternalStore(subscribeLook, readLook, () => DEFAULT_LOOK);
  return (
    <SettingRow label={theme("label")} description={t("themeLead")}>
      <Segmented<Look>
        legend={theme("label")}
        value={look}
        onChange={applyLook}
        options={[
          { value: "light", label: theme("light") },
          { value: "dark", label: theme("dark") },
        ]}
        className="w-full sm:w-56"
      />
    </SettingRow>
  );
}

function RemindersRow() {
  const daily = useTranslations("daily");
  const { status, busy, turnOn, turnOff } = useResetReminders();
  return (
    <SettingRow
      label={daily("alertsTitle")}
      description={status ? daily(`alerts.${status}`) : null}
    >
      {status === "off" && (
        <Button size="sm" disabled={busy} onClick={turnOn}>
          {daily("alertsOn")}
        </Button>
      )}
      {status === "on" && (
        <Button variant="secondary" size="sm" disabled={busy} onClick={turnOff}>
          {daily("alertsOff")}
        </Button>
      )}
    </SettingRow>
  );
}

function SignOutRow() {
  const t = useTranslations("account.settings");
  const e = useTranslations("editor");
  const [leaving, setLeaving] = useState(false);
  return (
    <SettingRow label={e("signOut")} description={t("signOutLead")}>
      <Button
        variant="secondary"
        size="sm"
        disabled={leaving}
        onClick={() => {
          setLeaving(true);
          void signOut().finally(() => setLeaving(false));
        }}
      >
        {e("signOut")}
      </Button>
    </SettingRow>
  );
}

export function AccountSettings({ me }: { me: Me }) {
  const t = useTranslations("account");
  const e = useTranslations("editor");
  const privacy = useTranslations("privacy");
  return (
    <div className="flex max-w-[52rem] flex-col gap-8">
      <SettingGroup title={t("settings.preferences")}>
        <LanguageRow />
        <ThemeRow />
        <RemindersRow />
      </SettingGroup>

      <SettingGroup title={t("settings.signInGroup")}>
        <SettingRow
          label={t("settings.accountTitle")}
          description={
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Tag>{e(`role.${me.user.role}`)}</Tag>
              <span>{t("whatEdit")}</span>
            </p>
          }
        >
          <Link href="/contribute" className="link inline-flex min-h-11 items-center font-bold">
            {t("toContribute")}
          </Link>
        </SettingRow>
        <OverlaySignIns />
        <SignOutRow />
      </SettingGroup>

      <SettingGroup title={t("settings.privacyGroup")}>
        <SettingRow label={privacy("analytics.title")} stacked>
          <AnalyticsChoice />
        </SettingRow>
        <SettingRow label={t("settings.dataTitle")} description={t("kept")}>
          <Link href="/privacy" className="link inline-flex min-h-11 items-center font-bold">
            {t("settings.privacyLink")}
          </Link>
        </SettingRow>
        <SettingRow label={privacy("removal.title")} description={privacy("removal.body")}>
          <a
            href={DISCORD_URL}
            target="_blank"
            rel="noreferrer"
            className="link inline-flex min-h-11 items-center font-bold"
          >
            {t("settings.removalLink")}
          </a>
        </SettingRow>
      </SettingGroup>
    </div>
  );
}
