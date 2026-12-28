"use client";

import { useTranslations } from "next-intl";
import { relativeAge, useTimedWords } from "@/app/components/tools/scan-words";
import { cn } from "@/lib/cn";
import { PARTNER_SITE } from "@/lib/planet-scan";

export function PartnerLink({ children }: { children: React.ReactNode }) {
  return (
    <a
      href={PARTNER_SITE}
      target="_blank"
      rel="noopener"
      className="link max-sm:py-3.5"
    >
      {children}
    </a>
  );
}

export function ScanCredit({
  checkedAt = null,
  now = null,
  className,
}: {
  checkedAt?: string | null;
  now?: number | null;
  className?: string;
}) {
  const t = useTranslations("marketBoard.planetScan");
  const { formatFor } = useTimedWords();
  return (
    <p className={cn("text-fine text-muted", className)}>
      {t.rich("credit", { link: (text) => <PartnerLink>{text}</PartnerLink> })}
      {checkedAt !== null && now !== null && (
        <>
          <span aria-hidden> · </span>
          {t("checked", { age: relativeAge(formatFor("planetScan.checked"), checkedAt, now) })}
        </>
      )}
    </p>
  );
}
