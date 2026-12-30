"use client";

import { useEffect, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Share } from "lucide-react";
import { useConsentPending } from "@/app/components/analytics/analytics-store";
import { Button } from "@/app/components/ui";
import { usePathname } from "@/i18n/navigation";
import { SITE_ICON } from "@/lib/site";
import {
  dismissInstall,
  installDirectly,
  recordPageView,
  snoozeInstall,
  useDirectInstall,
  useInstallPrompt,
} from "./install-store";

function Step({ number, children }: { number: number; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2.5">
      <span className="flex size-[1.625rem] flex-none items-center justify-center rounded-ctl bg-action font-extrabold text-action-ink tabular-nums">
        {number}
      </span>
      <span>{children}</span>
    </li>
  );
}

export function InstallPrompt() {
  const t = useTranslations("install");
  const pathname = usePathname();
  const platform = useInstallPrompt();
  const direct = useDirectInstall();
  const consentPending = useConsentPending();

  useEffect(() => {
    recordPageView();
  }, [pathname]);

  if (!platform || consentPending) return null;
  const bold = (chunks: ReactNode) => <b className="font-extrabold">{chunks}</b>;

  return (
    <aside
      aria-labelledby="install-title"
      className="on-sheet fixed inset-x-3 bottom-[calc(var(--spacing-tabbar,4rem)+env(safe-area-inset-bottom)+0.75rem)] z-notice mx-auto max-w-md rounded-[1.5rem] border-4 border-sheet-border bg-sheet p-4 text-ink shadow-[0_8px_0_var(--edge)] lg:bottom-3 cook-lift-notice xl:hidden"
    >
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={SITE_ICON}
          alt=""
          className="size-14 flex-none rounded-[0.875rem] border border-line bg-raise object-contain p-1"
        />
        <div className="min-w-0">
          <h2 id="install-title" className="text-subhead leading-tight">
            {t("title")}
          </h2>
          <p className="mt-0.5 text-fine text-muted">{t("lead")}</p>
        </div>
      </div>
      {platform === "android" && direct ? null : (
        <ol className="mt-3 flex flex-col gap-2 text-small font-bold">
          {platform !== "android" ? (
            <>
              <Step number={1}>
                {t.rich(platform === "ios" ? "iosShare" : "iosShareOther", {
                  b: bold,
                  icon: () => <Share aria-hidden className="mx-0.5 inline size-[1.125rem] align-[-3px]" strokeWidth={2.4} />,
                })}
              </Step>
              <Step number={2}>{t.rich("iosAdd", { b: bold })}</Step>
            </>
          ) : (
            <>
              <Step number={1}>{t.rich("androidMenu", { b: bold })}</Step>
              <Step number={2}>{t.rich("androidAdd", { b: bold })}</Step>
            </>
          )}
        </ol>
      )}
      <div className="mt-3.5 flex justify-end gap-2">
        <Button variant="secondary" onClick={snoozeInstall}>
          {t("later")}
        </Button>
        {platform === "android" && direct ? (
          <Button onClick={() => void installDirectly()}>{t("install")}</Button>
        ) : (
          <Button onClick={dismissInstall}>{t("done")}</Button>
        )}
      </div>
    </aside>
  );
}
