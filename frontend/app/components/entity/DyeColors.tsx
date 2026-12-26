import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { DyeArea, DyePart } from "@/lib/dye-colors";

const SWATCH = "size-5 flex-none rounded-ctl border border-line-strong forced-color-adjust-none";

export function DyeAreas({ areas }: { areas: readonly DyeArea[] }) {
  const t = useTranslations("detail");
  return (
    <span className="grid gap-2.5">
      {areas.map((area) => (
        <span key={area.n} className="block">
          <span className="block font-bold">{t("dyeArea", { n: area.n })}</span>
          <span className="mt-1 flex flex-wrap items-center gap-1.5">
            {area.colors.map(({ code, start }, at) => (
              <span
                key={at}
                role="img"
                aria-label={t(start ? "dyeColorStart" : "dyeColorOf", { n: at + 1, count: area.colors.length })}
                className={cn(SWATCH, start && "outline-2 outline-offset-2 outline-ink")}
                style={{ backgroundColor: code }}
              />
            ))}
          </span>
        </span>
      ))}
      <span className="block text-fine text-muted">{t("dyeStart")}</span>
    </span>
  );
}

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
                className={SWATCH}
                style={{ backgroundColor: code }}
              />
            ))}
          </span>
        ),
      )}
    </span>
  );
}
