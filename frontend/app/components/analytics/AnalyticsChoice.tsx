"use client";

import { useTranslations } from "next-intl";
import { chipClasses } from "@/app/components/ui";
import type { AnalyticsChoice as Choice } from "@/lib/analytics-consent";
import { analyticsTagLoaded } from "./AnalyticsTag";
import { setAnalyticsChoice, useAnalyticsState } from "./analytics-store";

export function AnalyticsChoice() {
  const t = useTranslations("consent");
  const state = useAnalyticsState();

  if (state === null) return <p className="min-h-20 text-fine text-muted">{t("loading")}</p>;

  const choose = (choice: Choice) => {
    setAnalyticsChoice(choice);
    if (choice === "no" && analyticsTagLoaded()) window.location.reload();
  };
  const status =
    state.choice === "yes"
      ? t("statusYes")
      : state.choice === "no"
        ? t("statusNo")
        : state.ask
          ? t("statusAsk")
          : t("statusDefault");

  return (
    <div className="min-h-20">
      <p role="status" className="font-bold">
        {status}
      </p>
      <div role="group" aria-label={t("choiceLabel")} className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={state.choice === "yes"}
          onClick={() => choose("yes")}
          className={chipClasses({ pressed: state.choice === "yes", roomy: true })}
        >
          {t("allow")}
        </button>
        <button
          type="button"
          aria-pressed={state.choice === "no"}
          onClick={() => choose("no")}
          className={chipClasses({ pressed: state.choice === "no", roomy: true })}
        >
          {t("decline")}
        </button>
      </div>
      <p className="mt-2 text-fine text-muted">{t("choiceNote")}</p>
    </div>
  );
}
