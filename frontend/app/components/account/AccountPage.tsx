"use client";

import { Fragment, useEffect, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Button, buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { ASK_REPORTS_CHANGED, editorApi, signInHref } from "@/lib/editor-api";
import type { SectionCounts } from "@/lib/api";
import { refreshAccount, signOut, useAccount } from "./account-store";
import { cn } from "@/lib/cn";
import { CollectionList } from "./CollectionList";
import type { Wardrobe } from "@/app/components/character/PiecePicker";
import { MyCharacterPanel } from "./MyCharacterPanel";
import { AskLogPanel } from "./AskLogPanel";
import { AskStatsPanel } from "./AskStatsPanel";
import { CodeReportsPanel } from "./CodeReportsPanel";
import { OverlaySignIns } from "./OverlaySignIns";
import { UninstallPanel } from "./UninstallPanel";
import { MarketAdminPanel } from "./MarketAdminPanel";
import { MobaiStatsPanel } from "./MobaiStatsPanel";
import { PlayerForm } from "./PlayerForm";
import { SiteStatsPanel } from "./SiteStatsPanel";
import {
  MyPlanetPanel,
  type PlanetChoice,
  type PlanetNeighbor,
} from "./MyPlanetPanel";

const TABS = ["collection", "planet", "character", "account"] as const;
const ADMIN_TAB = "admin";
const MARKET_TAB = "market";
const TRIXIE_TAB = "trixie-log";
const MOBAI_TAB = "mobai-log";
const CODES_TAB = "code-reports";
const UNINSTALL_TAB = "uninstall";
const ADMIN_TABS = [
  ADMIN_TAB,
  MARKET_TAB,
  TRIXIE_TAB,
  MOBAI_TAB,
  CODES_TAB,
  UNINSTALL_TAB,
] as const;
type Tab = (typeof TABS)[number] | (typeof ADMIN_TABS)[number];

function subscribeHash(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

const readHash = () => window.location.hash.slice(1);

export function AccountPage({
  neighbors,
  planets,
  totals,
  wardrobe,
}: {
  neighbors: PlanetNeighbor[];
  planets: PlanetChoice[];
  totals: SectionCounts;
  wardrobe: Wardrobe;
}) {
  const t = useTranslations("account");
  const e = useTranslations("editor");
  const account = useAccount({ eager: true });
  const [leaving, setLeaving] = useState(false);
  const hash = useSyncExternalStore(subscribeHash, readHash, () => "");
  const me = account.status === "signedIn" ? account.me : null;
  const tabs: readonly Tab[] =
    me?.user.role === "admin" ? [...TABS, ...ADMIN_TABS] : TABS;
  const tab: Tab = (tabs as readonly string[]).includes(hash)
    ? (hash as Tab)
    : "collection";
  const isAdmin = me?.user.role === "admin";
  const [openReports, setOpenReports] = useState(0);
  useEffect(() => {
    if (!isAdmin) return;
    let current = true;
    const load = () =>
      editorApi
        .askReportsOpen()
        .then((found) => {
          if (current) setOpenReports(found.open);
        })
        .catch(() => undefined);
    void load();
    window.addEventListener(ASK_REPORTS_CHANGED, load);
    return () => {
      current = false;
      window.removeEventListener(ASK_REPORTS_CHANGED, load);
    };
  }, [isAdmin]);

  return (
    <div className="container-page pt-5 sm:pt-8">
      <div className="sheet p-4 sm:p-[1.625rem]">
        <div className="flex max-w-measure flex-col items-start gap-3">
          <h1>{t("title")}</h1>
          {me ? (
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <span>
                {e.rich("signedInAs", {
                  name: me.user.username,
                  b: (chunks) => <b className="font-extrabold">{chunks}</b>,
                })}
              </span>
              <span className="rounded-full bg-panel-edge px-2 text-fine leading-5 font-extrabold">
                {e(`role.${me.user.role}`)}
              </span>
              <Button
                variant="quiet"
                size="sm"
                disabled={leaving}
                onClick={() => {
                  setLeaving(true);
                  void signOut().finally(() => setLeaving(false));
                }}
              >
                {e("signOut")}
              </Button>
            </p>
          ) : (
            <>
              <p className="text-lead">{t("lead")}</p>
              {account.status === "unavailable" ? (
                <>
                  <p>{t("unavailable")}</p>
                  <Button
                    variant="secondary"
                    onClick={() => void refreshAccount()}
                  >
                    {e("retry")}
                  </Button>
                </>
              ) : (
                <a href={signInHref("/account")} className={buttonClasses()}>
                  {e("signIn")}
                </a>
              )}
              <p className="text-small text-muted">{t("kept")}</p>
            </>
          )}

          {!me && (
            <>
              <h2 className="mt-4">{t("whatTitle")}</h2>
              <ul className="list-disc space-y-1 pl-5">
                <li>{t("whatEdit")}</li>
                <li>{t("whatLists")}</li>
              </ul>
              {me && (
                <Link href="/contribute" className="link">
                  {t("toContribute")}
                </Link>
              )}
            </>
          )}
        </div>
        {me && (
          <>
            <div
              role="tablist"
              aria-label={t("tabsLabel")}
              className="mt-5 flex flex-wrap gap-1.5 border-b-[3px] border-dotted border-line pb-3"
            >
              {tabs.map((key) => (
                <Fragment key={key}>
                  {key === ADMIN_TAB && (
                    <span
                      aria-hidden
                      className="mx-1 hidden w-0.5 self-stretch rounded-full bg-line-strong sm:block"
                    />
                  )}
                  <a
                    href={`#${key}`}
                    role="tab"
                    aria-selected={tab === key}
                    className={cn(
                      "inline-flex min-h-10 items-center rounded-full border-2 px-4 font-display font-extrabold transition-colors duration-150",
                      tab === key
                        ? "border-ink bg-ink text-paper"
                        : "border-line bg-chip text-ink hover:border-line-strong",
                    )}
                  >
                    {t(`tabs.${key}`)}
                    {key === TRIXIE_TAB && openReports > 0 && (
                      <span className="ml-2 rounded-full bg-action px-2 font-sans text-fine leading-5 font-extrabold text-action-ink tabular-nums">
                        {openReports}
                      </span>
                    )}
                  </a>
                </Fragment>
              ))}
            </div>
            <div className="mt-5">
              {tab === "account" && (
                <div className="flex flex-col gap-6">
                  <PlayerForm neighbors={neighbors} />
                  <OverlaySignIns />
                  <div className="flex max-w-measure flex-col items-start gap-3">
                    <h2>{t("whatTitle")}</h2>
                    <ul className="list-disc space-y-1 pl-5">
                      <li>{t("whatEdit")}</li>
                      <li>{t("whatLists")}</li>
                    </ul>
                    <Link href="/contribute" className="link">
                      {t("toContribute")}
                    </Link>
                  </div>
                </div>
              )}
              {tab === "planet" && (
                <MyPlanetPanel neighbors={neighbors} planets={planets} />
              )}
              {tab === "character" && <MyCharacterPanel wardrobe={wardrobe} />}
              {tab === "collection" && <CollectionList totals={totals} />}
              {tab === ADMIN_TAB && (
                <div className="flex flex-col gap-6">
                  <SiteStatsPanel />
                </div>
              )}
              {tab === TRIXIE_TAB && (
                <div className="flex flex-col gap-8">
                  <AskLogPanel key="site" source="site" />
                  <AskStatsPanel />
                </div>
              )}
              {tab === MOBAI_TAB && (
                <div className="flex flex-col gap-8">
                  <MobaiStatsPanel />
                  <AskLogPanel key="discord" source="discord" />
                </div>
              )}
              {tab === MARKET_TAB && <MarketAdminPanel />}
              {tab === CODES_TAB && <CodeReportsPanel />}
              {tab === UNINSTALL_TAB && <UninstallPanel />}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
