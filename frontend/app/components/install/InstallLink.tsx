"use client";

import { useTranslations } from "next-intl";
import { askToInstall, useInstallable } from "./install-store";

export function InstallLink({ className, onOpen }: { className?: string; onOpen?: () => void }) {
  const t = useTranslations("install");
  const installable = useInstallable();
  if (!installable) return null;
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        onOpen?.();
        askToInstall();
      }}
    >
      {t("link")}
    </button>
  );
}
