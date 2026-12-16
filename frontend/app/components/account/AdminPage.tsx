"use client";

import { useTranslations } from "next-intl";
import { Button, buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { signInHref } from "@/lib/editor-api";
import { refreshAccount, useAccount } from "./account-store";
import { AccountHeader, AccountLoading, useOpenReports } from "./AccountFrame";
import { AccountTabs, useHash } from "./AccountTabs";
import { adminTabFor, ADMIN_TABS } from "./admin-tabs";
import { AskLogPanel } from "./AskLogPanel";
import { AskStatsPanel } from "./AskStatsPanel";
import { CodeReportsPanel } from "./CodeReportsPanel";
import { MarketAdminPanel } from "./MarketAdminPanel";
import { MobaiStatsPanel } from "./MobaiStatsPanel";
import { SiteStatsPanel } from "./SiteStatsPanel";
import { UninstallPanel } from "./UninstallPanel";

function AdminPanel({ tab }: { tab: string }) {
  switch (adminTabFor(tab)) {
    case "admin":
      return <SiteStatsPanel />;
    case "market":
      return <MarketAdminPanel />;
    case "trixie-log":
      return (
        <div className="flex flex-col gap-8">
          <AskLogPanel key="site" source="site" />
          <AskStatsPanel />
        </div>
      );
    case "mobai-log":
      return (
        <div className="flex flex-col gap-8">
          <MobaiStatsPanel />
          <AskLogPanel key="discord" source="discord" />
        </div>
      );
    case "code-reports":
      return <CodeReportsPanel />;
    case "uninstall":
      return <UninstallPanel />;
  }
}

export function AdminPage() {
  const t = useTranslations("account");
  const e = useTranslations("editor");
  const account = useAccount({ eager: true });
  const hash = useHash();
  const me = account.status === "signedIn" ? account.me : null;
  const isAdmin = me?.user.role === "admin";
  const openReports = useOpenReports(isAdmin);
  const tab = adminTabFor(hash);
  const waiting = account.status === "idle" || account.status === "loading";

  return (
    <div className="container-page pt-5 sm:pt-8">
      <div className="sheet p-4 sm:p-[1.625rem]">
        <AccountHeader
          me={isAdmin ? me : null}
          title={t("adminPage.title")}
          lead={t("adminPage.lead")}
        />
        {waiting ? (
          <AccountLoading label={t("loading")} />
        ) : !isAdmin ? (
          <div className="mt-4 flex max-w-measure flex-col items-start gap-3">
            {account.status === "unavailable" ? (
              <>
                <p>{t("unavailable")}</p>
                <Button variant="secondary" onClick={() => void refreshAccount()}>
                  {e("retry")}
                </Button>
              </>
            ) : me ? (
              <p>{t("adminPage.notAdmin")}</p>
            ) : (
              <>
                <p>{t("adminPage.signIn")}</p>
                <a rel="nofollow" href={signInHref("/account/admin")} className={buttonClasses()}>
                  {e("signIn")}
                </a>
              </>
            )}
            <Link href="/account" className="link inline-flex min-h-11 items-center font-bold">
              {t("adminPage.back")}
            </Link>
          </div>
        ) : (
          <>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-b-4 border-dotted border-line pb-5 sm:mt-6">
              <AccountTabs
                label={t("adminPage.tabsLabel")}
                current={tab}
                className="max-sm:w-full"
                tabs={ADMIN_TABS.map((key) => ({
                  key,
                  label: t(`tabs.${key}`),
                  badge: key === "trixie-log" ? openReports : undefined,
                }))}
              />
              <Link href="/account" className="link inline-flex min-h-11 items-center font-bold">
                {t("adminPage.back")}
              </Link>
            </div>
            <div className="mt-6">
              <AdminPanel tab={tab} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
