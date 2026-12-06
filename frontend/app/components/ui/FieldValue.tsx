import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";

import { cn } from "@/lib/cn";
import type { Field } from "@/types/game-data";
import { Status } from "./Badge";
import { UnknownSlip } from "./Unknown";

export interface FieldValueProps<T> {
  field: Field<T>;
  children?: (value: T) => ReactNode;
  suffix?: ReactNode;
  showSource?: boolean;
  addAffordance?: boolean;
  className?: string;
}

export function FieldValue<T>({
  field,
  children,
  suffix,
  showSource = false,
  addAffordance = true,
  className,
}: FieldValueProps<T>) {
  const t = useTranslations("common");
  const format = useFormatter();

  if (field.value === null) {
    return (
      <span className={cn("inline-flex flex-wrap items-center gap-2", className)}>
        <UnknownSlip />
        {addAffordance && (
          <button
            type="button"
            disabled
            title={t("addThisHint")}
            className="cursor-not-allowed text-fine font-bold text-muted"
          >
            + {t("addThis")}
          </button>
        )}
      </span>
    );
  }

  const value = field.value;
  let rendered: ReactNode;
  if (children) rendered = children(value);
  else if (typeof value === "number") rendered = format.number(value);
  else if (typeof value === "boolean") rendered = value ? t("yes") : t("no");
  else rendered = String(value);

  return (
    <span className={cn("inline-flex flex-wrap items-center gap-2", className)}>
      <span>
        {rendered}
        {suffix}
      </span>
      {showSource && field.override !== undefined && (
        <Status kind="curated">{t("curated")}</Status>
      )}
    </span>
  );
}
