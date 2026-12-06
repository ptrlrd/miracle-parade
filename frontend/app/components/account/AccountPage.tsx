"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useFoundMap, useFoundReady } from "@/app/components/found/found-store";
import { Button, buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { signInHref } from "@/lib/editor-api";
import { refreshAccount, signOut, useAccount } from "./account-store";

export function AccountPage() {
  const t = useTranslations("account");
  const e = useTranslations("editor");
  const account = useAccount({ eager: true });
  const found = Object.keys(useFoundMap()).length;
  const ready = useFoundReady();
  const [leaving, setLeaving] = useState(false);
  const me = account.status === "signedIn" ? account.me : null;

  return (
    <div className="container-page pt-5 sm:pt-8">
      <div className="sheet p-4 sm:p-[1.625rem]">
        <div className="flex max-w-[68ch] flex-col items-start gap-3">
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
                  <Button variant="secondary" onClick={() => void refreshAccount()}>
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

          <h2 className="mt-4">{t("whatTitle")}</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>{t("whatEdit")}</li>
            <li>{t("whatLists")}</li>
          </ul>
          <p className="rounded-ctl border-l-8 border-action bg-note px-3.5 py-2.5 text-small font-bold">
            {t("listsNow")}
          </p>
          <p className="text-small">{!ready ? "–" : found === 0 ? t("foundNone") : t("foundSome", { count: found })}</p>
          {me && (
            <Link href="/contribute" className="link">
              {t("toContribute")}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
