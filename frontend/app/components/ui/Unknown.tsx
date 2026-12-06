import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

export interface UnknownSlipProps {
  children?: ReactNode;
  className?: string;
}

export function UnknownSlip({ children, className }: UnknownSlipProps) {
  const t = useTranslations("common");
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-tag border-2 border-dashed border-rule-strong px-1.5 text-fine leading-5 whitespace-nowrap text-muted",
        className,
      )}
    >
      {children ?? t("unknown")}
    </span>
  );
}
