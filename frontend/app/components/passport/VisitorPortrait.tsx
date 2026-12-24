"use client";

import { useTranslations } from "next-intl";
import { Segmented } from "@/app/components/ui";
import type { StoredPortrait } from "@/lib/passport-neighbor";
import { useNeighborName } from "./use-neighbor-name";

type Choice = "neighbor" | "me";

export function VisitorPortrait({
  portrait,
  hasOwn,
  hasPassport,
  onSwitch,
  onRemove,
}: {
  portrait: StoredPortrait;
  hasOwn: boolean;
  hasPassport: boolean;
  onSwitch: (on: boolean) => void;
  onRemove: () => void;
}) {
  const t = useTranslations("passportStage.portrait");
  const name = useNeighborName(portrait.who);
  return (
    <div role="group" aria-label={t("title")} className="flex flex-col gap-2 rounded-ctl bg-note p-3">
      <p className="text-small font-bold">{t("title")}</p>
      {hasOwn && (
        <Segmented<Choice>
          legend={t("legend")}
          name="visitor-portrait"
          value={portrait.on ? "neighbor" : "me"}
          onChange={(next) => onSwitch(next === "neighbor")}
          options={[
            { value: "neighbor", label: name },
            { value: "me", label: t("me") },
          ]}
        />
      )}
      <p className="text-fine text-muted">
        {hasPassport ? t("note", { name }) : t("noteNew", { name })}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <button type="button" onClick={onRemove} className="link inline-flex min-h-11 cursor-pointer items-center text-small font-bold">
          {t("remove", { name })}
        </button>
      </div>
    </div>
  );
}
