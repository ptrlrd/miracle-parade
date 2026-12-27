"use client";

import { Fragment, use } from "react";
import { useLocale, useTranslations } from "next-intl";
import { SpecimenArt } from "@/app/components/art/SpecimenArt";
import {
  Mark,
  MarkGlyph,
  Rarity,
  Tag,
  type MarkGlyphName,
} from "@/app/components/ui";
import { HTML_LANG } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { SEASONS, WEATHERS } from "@/types/game-data";
import { needSequence } from "./need-sequence";
import { LinkPreviewContext } from "./preview-context";
import type { BrowseLink, BrowseNeed, BrowseNeedPart, BrowseValue } from "./types";

export type ValueVariant = "cell" | "stack" | "plate" | "card";

function LinkArt({ link }: { link: BrowseLink }) {
  return <SpecimenArt source={link.art} className="size-[1.125rem] shrink-0" />;
}

const qty = (link: BrowseLink) => (link.qty === undefined ? "" : ` ×${link.qty}`);

function InlineLink({ link }: { link: BrowseLink }) {
  const previewHandlers = use(LinkPreviewContext);
  return (
    <Link
      href={link.href}
      {...previewHandlers?.(link)}
      className="group/link inline-flex max-w-full items-center gap-1 rounded-[4px] py-0.5"
    >
      <LinkArt link={link} />
      <span className="link truncate group-hover/link:underline">{link.label}</span>
      {link.qty !== undefined && <span className="text-muted tabular-nums">×{link.qty}</span>}
    </Link>
  );
}

type Translate = ReturnType<typeof useTranslations<"recipeFinder">>;

function needName(need: BrowseNeed, t: Translate): string {
  const name = need.parts.map((part) => part.label).join(t("either"));
  return need.qty > 1 ? t("times", { name, count: need.qty }) : name;
}

function NeedPart({ part }: { part: BrowseNeedPart }) {
  const inner = (
    <>
      {part.art && <SpecimenArt source={part.art} className="size-[1.125rem] shrink-0" />}
      <span>{part.label}</span>
    </>
  );
  return part.href ? (
    <Link href={part.href} className="link inline-flex items-center gap-1 rounded-[4px] hover:underline">
      {inner}
    </Link>
  ) : (
    <span className="inline-flex items-center gap-1">{inner}</span>
  );
}

export function NeedPills({
  needs,
  className,
}: {
  needs: BrowseNeed[];
  className?: string;
}) {
  const t = useTranslations("recipeFinder");
  return (
    <ul className={cn("flex flex-wrap gap-1", className)}>
      {needs.map((need, at) => (
        <li
          key={at}
          className="inline-flex min-h-7 items-center gap-1 rounded-ctl border-2 border-line bg-chip px-2 text-fine leading-tight font-bold"
        >
          {needSequence(need.parts).map((token, index) =>
            token.type === "either" ? (
              <Fragment key={index}>
                <span aria-hidden className="text-muted">
                  /
                </span>
                <span className="sr-only">{t("either")}</span>
              </Fragment>
            ) : (
              <NeedPart key={index} part={token.part} />
            ),
          )}
          {need.qty > 1 && <span className="text-muted tabular-nums">×{need.qty}</span>}
        </li>
      ))}
    </ul>
  );
}

function NeedsView({
  needs,
  variant,
  className,
}: {
  needs: BrowseNeed[];
  variant: ValueVariant;
  className?: string;
}) {
  const t = useTranslations("recipeFinder");
  const bs = useTranslations("browse");
  const names = needs.map((need) => needName(need, t)).join(", ");
  if (variant === "cell") return <NeedPills needs={needs} className={className} />;
  if (variant === "card") {
    return (
      <span className={cn("inline-flex flex-wrap justify-end gap-x-2.5 gap-y-1", className)}>
        {needs.map((need, at) => (
          <span key={at} className="inline-flex items-center gap-1">
            {need.parts[0]?.art && <SpecimenArt source={need.parts[0].art} className="size-[1.125rem] shrink-0" />}
            {needName(need, t)}
          </span>
        ))}
      </span>
    );
  }
  if (variant === "plate") {
    const shown = needs.slice(0, needs.length > 3 ? 2 : 3);
    const rest = needs.length - shown.length;
    return (
      <span className="flex w-full min-w-0 flex-col">
        {shown.map((need, at) => (
          <span key={at} aria-hidden className="flex items-center justify-between gap-1.5">
            <span className="flex min-w-0 items-center gap-1">
              {need.parts[0]?.art && (
                <SpecimenArt source={need.parts[0].art} className="size-[1.125rem] shrink-0" />
              )}
              <span className="min-w-0 hyphens-auto [overflow-wrap:anywhere]">{need.parts.map((part) => part.label).join(t("either"))}</span>
            </span>
            {need.qty > 1 && <span className="shrink-0 font-extrabold text-ink tabular-nums">×{need.qty}</span>}
          </span>
        ))}
        {rest > 0 && (
          <span aria-hidden className="tabular-nums">
            {bs("moreOptions", { count: rest })}
          </span>
        )}
        <span className="sr-only">{names}</span>
      </span>
    );
  }
  const pictured = needs.flatMap((need) => (need.parts[0]?.art ? [need.parts[0].art] : [])).slice(0, 4);
  return (
    <span title={names} className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      {pictured.length > 0 && (
        <span aria-hidden className="flex shrink-0 -space-x-1">
          {pictured.map((art, at) => (
            <SpecimenArt key={at} source={art} className="size-[1.125rem] rounded-ctl" />
          ))}
        </span>
      )}
      <span aria-hidden className="truncate">
        {names}
      </span>
      <span className="sr-only">{names}</span>
    </span>
  );
}

export interface BrowseValueViewProps {
  value: BrowseValue;
  variant?: ValueVariant;
  className?: string;
}

export function BrowseValueView({ value, variant = "cell", className }: BrowseValueViewProps) {
  const bs = useTranslations("browse");
  const t = useTranslations();
  const compact = variant === "plate" || variant === "stack";
  const list = new Intl.ListFormat(HTML_LANG[useLocale()], { type: "conjunction" });

  switch (value.type) {
    case "text":
      if (value.glyph && variant !== "cell") {
        return (
          <span className={cn("inline-flex items-center gap-1 whitespace-nowrap", className)}>
            <MarkGlyph name={value.glyph} className={compact ? "size-[13px]!" : "size-4!"} />
            <span>{value.text}</span>
          </span>
        );
      }
      if (value.href && variant === "cell") {
        return (
          <Link href={value.href} className={cn("link", className)}>
            {value.text}
          </Link>
        );
      }
      return <span className={className}>{value.text}</span>;

    case "needs":
      return <NeedsView needs={value.needs} variant={variant} className={className} />;

    case "tags":
      if (variant === "card") {
        return (
          <span className={cn("inline-flex flex-wrap gap-1", className)}>
            {value.tags.map((tag) => (
              <Tag key={tag}>{tag}</Tag>
            ))}
          </span>
        );
      }
      return <span className={className}>{value.tags.join(", ")}</span>;

    case "rarity":
      return <Rarity rarity={value.value} className={className} />;

    case "seasons":
    case "weather": {
      const isSeason = value.type === "seasons";
      const all: readonly MarkGlyphName[] = isSeason ? SEASONS : WEATHERS;
      const active: readonly MarkGlyphName[] = isSeason ? value.seasons : value.weather;
      const any = active.length >= all.length;
      const word = (name: MarkGlyphName) =>
        isSeason
          ? t(`season.${name as (typeof SEASONS)[number]}`)
          : t(`weather.${name as (typeof WEATHERS)[number]}`);
      const anyLabel = t(isSeason ? "common.anySeason" : "common.anyWeather");
      if (active.length === 0) return null;
      if (variant === "plate" || variant === "stack") {
        const words = any ? anyLabel : list.format(active.map(word));
        return (
          <span title={words} className={cn("truncate font-bold text-ink", className)}>
            {words}
          </span>
        );
      }
      if (any) return <Mark glyph="any" label={anyLabel} className={className} />;
      return (
        <span
          className={cn(
            "inline-flex flex-wrap gap-x-2.5 gap-y-0.5",
            variant === "card" && "justify-end",
            className,
          )}
        >
          {active.map((name) => (
            <Mark key={name} glyph={name} label={word(name)} />
          ))}
        </span>
      );
    }

    case "links": {
      if (variant === "cell") {
        return (
          <span className={cn("inline-flex max-w-full flex-wrap gap-x-3 gap-y-0.5", className)}>
            {value.links.map((link) => (
              <InlineLink key={link.href} link={link} />
            ))}
          </span>
        );
      }
      if (variant === "card") {
        return (
          <span className={cn("inline-flex flex-wrap justify-end gap-x-2.5 gap-y-1", className)}>
            {value.links.map((link) => (
              <span key={link.href} className="inline-flex items-center gap-1">
                <LinkArt link={link} />
                {link.label}
                {link.qty !== undefined && <span className="text-muted">×{link.qty}</span>}
              </span>
            ))}
          </span>
        );
      }
      const names = value.links.map((link) => `${link.label}${qty(link)}`).join(", ");
      if (variant === "plate" && value.links.some((link) => link.qty !== undefined)) {
        const shown = value.links.slice(0, value.links.length > 3 ? 2 : 3);
        const rest = value.links.length - shown.length;
        return (
          <span className="flex w-full min-w-0 flex-col">
            {shown.map((link) => (
              <span key={link.href} aria-hidden className="flex items-baseline justify-between gap-1.5">
                <span className="min-w-0 hyphens-auto [overflow-wrap:anywhere]">{link.label}</span>
                <span className="shrink-0 font-extrabold text-ink tabular-nums">×{link.qty}</span>
              </span>
            ))}
            {rest > 0 && (
              <span aria-hidden className="tabular-nums">
                {bs("moreOptions", { count: rest })}
              </span>
            )}
            <span className="sr-only">{names}</span>
          </span>
        );
      }
      if (variant === "plate" || variant === "stack") {
        return (
          <span title={names} className={cn("flex min-w-0 flex-wrap items-baseline gap-x-1 leading-tight", className)}>
            <span aria-hidden className={value.links.length > 1 ? "min-w-0 break-words" : "min-w-0 truncate"}>
              {value.links[0].label}
            </span>
            {value.links.length > 1 && (
              <span aria-hidden className="whitespace-nowrap tabular-nums">
                {bs("andMore", { count: value.links.length - 1 })}
              </span>
            )}
            <span className="sr-only">{names}</span>
          </span>
        );
      }
      return <span className={className}>{names}</span>;
    }

    case "none":
      if (variant !== "cell") return null;
      return (
        <span className={cn("text-muted", className)} title={bs("notApplicable")}>
          <span aria-hidden>–</span>
          <span className="sr-only">{bs("notApplicable")}</span>
        </span>
      );
  }
}

export function applies(value: BrowseValue | undefined): value is BrowseValue {
  if (value === undefined || value.type === "none") return false;
  if (value.type === "seasons") return value.seasons.length > 0;
  if (value.type === "weather") return value.weather.length > 0;
  return true;
}
