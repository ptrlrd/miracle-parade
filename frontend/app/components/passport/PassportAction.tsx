"use client";

import { useTranslations } from "next-intl";
import { useAccount } from "@/app/components/account/account-store";
import { usePlayer } from "@/app/components/account/player-store";
import { buttonClasses } from "@/app/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { signInHref } from "@/lib/editor-api";
import { playerIsEmpty } from "@/lib/player-profile";

export function PassportAction() {
  const t = useTranslations("passportPage.action");
  const account = useAccount({ eager: true });
  const player = usePlayer();

  if (account.status !== "signedIn") {
    return (
      <a rel="nofollow" href={signInHref("/account#passport")} className={buttonClasses()}>
        {t("signIn")}
      </a>
    );
  }
  const started = !playerIsEmpty(player);
  return (
    <div className="flex flex-col items-start gap-1.5">
      <Link href="/account#passport" className={buttonClasses()}>
        {started ? t("edit") : t("make")}
      </Link>
      <p className="text-fine text-muted">{started ? t("editHint") : t("makeHint")}</p>
    </div>
  );
}
