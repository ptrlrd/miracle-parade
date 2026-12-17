"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { MyAvatar } from "@/app/components/character/MyAvatar";

export function MyCharacterPanel() {
  const t = useTranslations("account");
  const uid = useId();
  return (
    <section aria-labelledby={`${uid}-title`} className="section-clothing flex flex-col gap-4">
      <div>
        <h2 id={`${uid}-title`}>{t("characterTitle")}</h2>
        <p className="mt-1 max-w-measure text-small text-muted">{t("characterLead")}</p>
      </div>
      <MyAvatar returnKey="account" />
    </section>
  );
}
