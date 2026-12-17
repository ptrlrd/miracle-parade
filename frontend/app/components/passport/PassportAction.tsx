"use client";

import { useTranslations } from "next-intl";
import { usePlayer } from "@/app/components/account/player-store";
import { useProfileSynced, useSessionView } from "@/app/components/account/session-view";
import { buttonClasses } from "@/app/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { signInHref } from "@/lib/editor-api";
import { playerIsEmpty } from "@/lib/player-profile";

export function PassportAction() {
  const t = useTranslations("passportPage.action");
  const view = useSessionView();
  const synced = useProfileSynced();
  const player = usePlayer();

  if (view === "pending") {
    return (
      <div className="min-h-[4.5rem]">
        <span aria-hidden className={`${buttonClasses()} invisible`}>
          {t("signIn")}
        </span>
      </div>
    );
  }
  if (view === "signedOut") {
    return (
      <div className="min-h-[4.5rem]">
        <a rel="nofollow" href={signInHref("/account#passport")} className={buttonClasses()}>
          {t("signIn")}
        </a>
      </div>
    );
  }
  const started = !playerIsEmpty(player) || !synced;
  return (
    <div className="flex min-h-[4.5rem] flex-col items-start gap-1.5">
      <Link href="/account#passport" className={buttonClasses()}>
        {started ? t("edit") : t("make")}
      </Link>
      <p className="text-fine text-muted">{started ? t("editHint") : t("makeHint")}</p>
    </div>
  );
}
