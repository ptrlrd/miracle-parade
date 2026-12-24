"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/app/components/ui";
import { getPathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/locales";
import { hashOf } from "@/lib/hash";
import type { SectionCounts } from "@/lib/api";
import { refreshAccount, useAccount } from "./account-store";
import { CollectionList } from "./CollectionList";
import { AccountBand, AccountLoading, useOpenReports } from "./AccountFrame";
import { PageBody } from "@/app/components/shell/PageBand";
import { AccountSettings } from "./AccountSettings";
import { SignInView } from "./SignInView";
import { SignOutButton } from "./SignOutButton";
import { AccountTabs, useHash } from "./AccountTabs";
import { ADMIN_TABS } from "./admin-tabs";
import { MyCharacterPanel } from "./MyCharacterPanel";
import { PassportPanel } from "./PassportPanel";
import { PlayerForm } from "./PlayerForm";
import {
  MyPlanetPanel,
  type PlanetChoice,
  type PlanetNeighbor,
} from "./MyPlanetPanel";

const SETTLE_MS = 4000;
const USER_INPUT = ["wheel", "touchmove", "pointerdown", "keydown"] as const;

function holdScrollOnTarget(id: string): () => void {
  let placedAt = 0;
  const place = () => {
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({ behavior: "instant" });
    placedAt = window.scrollY;
  };
  place();
  const resting = document.getElementById(id)?.getBoundingClientRect().top ?? 0;
  const observer = new ResizeObserver(() => {
    const target = document.getElementById(id);
    if (target && Math.abs(target.getBoundingClientRect().top - resting) > 4) place();
  });
  observer.observe(document.body);
  const onScroll = () => {
    if (Math.abs(window.scrollY - placedAt) > 1) stop();
  };
  const stop = () => {
    observer.disconnect();
    window.clearTimeout(timer);
    window.removeEventListener("scroll", onScroll);
    for (const type of USER_INPUT) window.removeEventListener(type, stop);
  };
  const timer = window.setTimeout(stop, SETTLE_MS);
  window.addEventListener("scroll", onScroll, { passive: true });
  for (const type of USER_INPUT) window.addEventListener(type, stop, { passive: true });
  return stop;
}

const TABS = ["profile", "collection", "settings"] as const;
type Tab = (typeof TABS)[number];
const PROFILE_PARTS = ["planet", "character", "passport"] as const;
const ALIASES: Record<string, Tab> = { planet: "profile", character: "profile", passport: "profile", account: "settings" };

function tabFor(hash: string): Tab {
  if ((TABS as readonly string[]).includes(hash)) return hash as Tab;
  return ALIASES[hash] ?? "profile";
}

function Profile({
  neighbors,
  planets,
}: {
  neighbors: PlanetNeighbor[];
  planets: PlanetChoice[];
}) {
  const t = useTranslations("account");
  return (
    <div className="flex flex-col">
      <p className="mb-6 max-w-[44rem] rounded-ctl bg-note px-3.5 py-2.5 text-small font-bold">
        {t("savedAccount")}
      </p>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start lg:gap-10">
        <PlayerForm />
        <div
          id="character"
          className="mt-8 scroll-mt-24 border-t border-line-strong pt-7 lg:mt-0 lg:border-t-0 lg:pt-0"
        >
          <MyCharacterPanel />
        </div>
      </div>
      <PassportPanel />
      <div id="planet" className="mt-8 scroll-mt-24 border-t border-line-strong pt-7">
        <MyPlanetPanel neighbors={neighbors} planets={planets} />
      </div>
    </div>
  );
}

export function AccountPage({
  neighbors,
  planets,
  totals,
}: {
  neighbors: PlanetNeighbor[];
  planets: PlanetChoice[];
  totals: SectionCounts;
}) {
  const t = useTranslations("account");
  const e = useTranslations("editor");
  const locale = useLocale() as Locale;
  const account = useAccount({ eager: true });
  const hash = useHash();
  const me = account.status === "signedIn" ? account.me : null;
  const isAdmin = me?.user.role === "admin";
  const openReports = useOpenReports(isAdmin);
  const tab = tabFor(hash);
  const [forwarding, setForwarding] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    const live = hashOf(window.location.hash);
    if (!(ADMIN_TABS as readonly string[]).includes(live)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForwarding(true);
    window.location.replace(`${getPathname({ href: "/account/admin", locale })}#${live}`);
  }, [isAdmin, hash, locale]);

  const signedIn = me !== null;
  useEffect(() => {
    if (!signedIn || !(PROFILE_PARTS as readonly string[]).includes(hash)) return;
    return holdScrollOnTarget(hash);
  }, [signedIn, hash]);

  const waiting = account.status === "idle" || account.status === "loading" || forwarding;

  const unavailable = account.status === "unavailable";
  const signedOutAction = unavailable ? (
    <Button variant="secondary" onClick={() => void refreshAccount()}>
      {e("retry")}
    </Button>
  ) : undefined;
  const signedOutLead = unavailable ? t("unavailable") : undefined;
  const bandTitle = !waiting && !me && !unavailable ? t("signIn") : t("title");

  return (
    <>
      <AccountBand
        me={me}
        title={bandTitle}
        lead={waiting ? "\u00a0" : !me ? signedOutLead : undefined}
        action={waiting ? <span aria-hidden className="block h-12 w-24" /> : !me ? signedOutAction : undefined}
      />
      <PageBody className="min-h-[calc(100svh-17.5rem)]">
        {waiting ? (
          <AccountLoading label={t("loading")} />
        ) : !me ? (
          <SignInView next="/account" />
        ) : (
          <>
            <div className="border-b border-line-strong pb-5">
              <AccountTabs
                label={t("tabsLabel")}
                current={tab}
                className="max-sm:w-full sm:inline-flex"
                tabs={[
                  ...TABS.map((key) => ({ key, label: t(`tabs.${key}`) })),
                  ...(isAdmin
                    ? [{ key: "admin", label: t("adminLink"), href: "/account/admin", badge: openReports }]
                    : []),
                ]}
              />
            </div>
            <div key={me.user.id}>
              {tab === "profile" && <Profile neighbors={neighbors} planets={planets} />}
              {tab === "collection" && <CollectionList totals={totals} />}
              {tab === "settings" && <AccountSettings me={me} />}
            </div>
            <div className="border-t border-line-strong pt-6">
              <SignOutButton className="w-full sm:w-auto" />
            </div>
          </>
        )}
      </PageBody>
    </>
  );
}
