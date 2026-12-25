"use client";

import { useTranslations } from "next-intl";
import { Button, buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { signInHref } from "@/lib/editor-api";
import { refreshAccount, useAccount } from "./account-store";
import { AccountBand, AccountLoading, useOpenReports } from "./AccountFrame";
import { PageBody } from "@/app/components/shell/PageBand";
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
          <AskLogPanel key="overlay" source="overlay" />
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

  const gateAction =
    account.status === "unavailable" ? (
      <Button variant="secondary" onClick={() => void refreshAccount()}>
        {e("retry")}
      </Button>
    ) : !me ? (
      <a rel="nofollow" href={signInHref("/account/admin")} className={buttonClasses()}>
        {e("signIn")}
      </a>
    ) : undefined;

  return (
    <>
      <AccountBand
        me={isAdmin ? me : null}
        title={t("adminPage.title")}
        lead={t("adminPage.lead")}
        action={!waiting && !isAdmin ? gateAction : undefined}
      />
      <PageBody className="min-h-[calc(100svh-17.5rem)]">
        {waiting ? (
          <AccountLoading label={t("loading")} />
        ) : !isAdmin ? (
          <div className="flex max-w-measure flex-col items-start gap-3">
            {account.status === "unavailable" ? (
              <p>{t("unavailable")}</p>
            ) : me ? (
              <p>{t("adminPage.notAdmin")}</p>
            ) : (
              <p>{t("adminPage.signIn")}</p>
            )}
            <Link href="/account" className="link inline-flex min-h-11 items-center font-bold">
              {t("adminPage.back")}
            </Link>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line-strong pb-5">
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
            <div>
              <AdminPanel tab={tab} />
            </div>
          </>
        )}
      </PageBody>
    </>
  );
}
