import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { DyeArea, DyePart } from "@/lib/dye-colors";
import { SubHeading } from "./sections";

const SWATCH = "flex-none rounded-ctl border border-line-strong forced-color-adjust-none";

export function DyeAreas({ areas }: { areas: readonly DyeArea[] }) {
  const t = useTranslations("detail");
  return (
    <div className="grid gap-5">
      {areas.map((area) => (
        <div key={area.n}>
          <SubHeading>{t("dyeArea", { n: area.n })}</SubHeading>
          <ul className="flex flex-wrap items-center gap-2.5">
            {area.colors.map(({ code, start }, at) => (
              <li key={at} className="flex min-h-10 items-center gap-2.5">
                <span
                  role="img"
                  aria-label={t("dyeColorOf", { n: at + 1, count: area.colors.length })}
                  className={cn(SWATCH, "size-8", start && "outline-2 outline-offset-2 outline-ink")}
                  style={{ backgroundColor: code }}
                />
                {start && <span className="text-small font-bold">{t("dyeStarting")}</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export interface DyeingFact {
  id: string;
  label: ReactNode;
  body: ReactNode;
}

export function DyeingFacts({ facts }: { facts: readonly DyeingFact[] }) {
  return (
    <div className="mt-5 grid max-w-measure gap-2 text-small">
      {facts.map(({ id, label, body }) => (
        <p key={id}>
          <span className="font-extrabold">{label}:</span> {body}
        </p>
      ))}
    </div>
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
                className={cn(SWATCH, "size-5")}
                style={{ backgroundColor: code }}
              />
            ))}
          </span>
        ),
      )}
    </span>
  );
}
