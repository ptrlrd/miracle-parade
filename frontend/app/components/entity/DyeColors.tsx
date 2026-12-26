import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { DyePart } from "@/lib/dye-colors";

export function DyeColors({ parts }: { parts: readonly DyePart[] }) {
  const t = useTranslations("detail");
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {parts.map((part, at) =>
        "text" in part ? (
          <span key={at}>{part.text}</span>
        ) : (
          <span key={at} className={cn("flex items-center gap-1.5", part.colors.length > 1 && "w-full flex-wrap")}>
            {part.label && <span>{part.label}</span>}
            {part.colors.map(({ code, n, count }, index) => (
              <span
                key={index}
                role="img"
                aria-label={n === null ? t("dyeColorPlain") : count > 1 ? t("dyeColorOf", { n, count }) : t("dyeColor", { n })}
                className="size-5 flex-none rounded-ctl border border-line-strong forced-color-adjust-none"
                style={{ backgroundColor: code }}
              />
            ))}
          </span>
        ),
      )}
    </span>
  );
}
