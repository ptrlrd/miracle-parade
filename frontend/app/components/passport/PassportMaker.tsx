"use client";

import { useTranslations } from "next-intl";
import { useAccount } from "@/app/components/account/account-store";
import { useSessionView } from "@/app/components/account/session-view";
import { AnonymousMaker } from "./AnonymousMaker";
import { PassportPanel } from "@/app/components/account/PassportPanel";
import { ClaimOffer } from "./ClaimOffer";
import { PassportDress } from "./PassportDress";
import { SampleFigure } from "./PassportStage";

export function PassportMakerWaiting() {
  return <div aria-hidden className="min-h-[28rem] rounded-panel bg-raise" />;
}

export function PassportMaker() {
  const view = useSessionView();
  const account = useAccount();
  const t = useTranslations("passportPage");
  if (view === "pending") return <PassportMakerWaiting />;
  if (view === "signedIn") {
    return (
      <PassportPanel
        key={account.status === "signedIn" ? account.me.user.id : ""}
        standalone
        editLabel={t("action.edit")}
        whenEmpty={
          <div className="flex flex-col gap-6">
            <SampleFigure caption={t("sampleNote")} />
            <PassportDress source={null} />
            <ClaimOffer />
          </div>
        }
      />
    );
  }
  return <AnonymousMaker />;
}
