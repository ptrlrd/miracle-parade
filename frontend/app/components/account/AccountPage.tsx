"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button, buttonClasses, LeafHeading } from "@/app/components/ui";
import { getPathname, Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/locales";
import { signInHref } from "@/lib/editor-api";
import { hashOf } from "@/lib/hash";
import type { SectionCounts } from "@/lib/api";
import { refreshAccount, useAccount } from "./account-store";
import { CollectionList } from "./CollectionList";
import { AccountHeader, AccountLoading, useOpenReports } from "./AccountFrame";
import { AccountSettings } from "./AccountSettings";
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

function SignedOut({ unavailable }: { unavailable: boolean }) {
  const t = useTranslations("account");
  const e = useTranslations("editor");
  return (
    <div className="mt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start lg:gap-10">
      <div className="flex max-w-measure flex-col items-start gap-3">
        <p className="text-lead">{t("lead")}</p>
        {unavailable ? (
          <>
            <p>{t("unavailable")}</p>
            <Button variant="secondary" onClick={() => void refreshAccount()}>
              {e("retry")}
            </Button>
          </>
        ) : (
          <a rel="nofollow" href={signInHref("/account")} className={buttonClasses()}>
            {e("signIn")}
          </a>
        )}
        <p className="text-small text-muted">{t("kept")}</p>
      </div>
      <section aria-labelledby="account-what" className="panel mt-6 lg:mt-0">
        <LeafHeading id="account-what" title={t("whatTitle")} tone="neighbors" />
        <ul className="list-disc space-y-1 pl-5">
          <li>{t("whatEdit")}</li>
          <li>{t("whatLists")}</li>
        </ul>
        <Link href="/contribute" className="link mt-3 inline-flex min-h-11 items-center">
          {t("toContribute")}
        </Link>
      </section>
    </div>
  );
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
          className="mt-8 scroll-mt-24 border-t-4 border-dotted border-line pt-7 lg:mt-0 lg:border-t-0 lg:pt-0"
        >
          <MyCharacterPanel />
        </div>
      </div>
      <PassportPanel />
      <div id="planet" className="mt-8 scroll-mt-24 border-t-4 border-dotted border-line pt-7">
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

  return (
    <div className="container-page pt-5 sm:pt-8">
      <div className="sheet p-4 sm:p-[1.625rem]">
        <AccountHeader me={me} title={t("title")} />
        {waiting ? (
          <AccountLoading label={t("loading")} />
        ) : !me ? (
          <SignedOut unavailable={account.status === "unavailable"} />
        ) : (
          <>
            <div className="mt-5 border-b-4 border-dotted border-line pb-5 sm:mt-6">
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
            <div className="mt-6">
              {tab === "profile" && (
                <Profile neighbors={neighbors} planets={planets} />
              )}
              {tab === "collection" && <CollectionList totals={totals} />}
              {tab === "settings" && <AccountSettings me={me} />}
            </div>
            <div className="mt-10 border-t-4 border-dotted border-line pt-6">
              <SignOutButton className="w-full sm:w-auto" />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
