"use client";

import { useTranslations } from "next-intl";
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

export function ScanCredit({ className }: { className?: string }) {
  const t = useTranslations("marketBoard.planetScan");
  return (
    <p className={cn("text-fine text-muted", className)}>
      {t.rich("credit", { link: (text) => <PartnerLink>{text}</PartnerLink> })}
    </p>
  );
}
