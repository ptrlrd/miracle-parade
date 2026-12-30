"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { setAnalyticsChoice, useConsentPending } from "./analytics-store";

export function ConsentBar() {
  const t = useTranslations("consent");
  const pending = useConsentPending();
  if (!pending) return null;

  return (
    <aside
      aria-label={t("label")}
      className="on-sheet fixed inset-x-3 bottom-[calc(var(--spacing-tabbar,4rem)+env(safe-area-inset-bottom)+0.75rem)] z-notice mx-auto flex max-w-2xl flex-wrap items-center justify-end gap-x-4 gap-y-2.5 rounded-[1.25rem] border-[3px] border-sheet-border bg-sheet px-3.5 py-2.5 text-ink shadow-[0_6px_0_var(--edge)] sm:px-4 sm:py-3 lg:bottom-3 cook-lift-notice"
    >
      <p className="min-w-0 flex-1 basis-64 text-fine sm:text-small">
        {t.rich("body", {
          link: (chunks: ReactNode) => (
            <Link href="/privacy" className="link font-bold">
              {chunks}
            </Link>
          ),
        })}
      </p>
      <div className="flex flex-none gap-2">
        <Button variant="secondary" size="sm" className="max-sm:min-h-11 max-sm:px-4" onClick={() => setAnalyticsChoice("no")}>
          {t("decline")}
        </Button>
        <Button variant="secondary" size="sm" className="max-sm:min-h-11 max-sm:px-4" onClick={() => setAnalyticsChoice("yes")}>
          {t("allow")}
        </Button>
      </div>
    </aside>
  );
}
