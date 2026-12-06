"use client";

import { use } from "react";
import { useTranslations } from "next-intl";
import { SpecimenArt } from "@/app/components/art/SpecimenArt";
import {
  Mark,
  MarkGlyph,
  Rarity,
  Tag,
  UnknownSlip,
  type MarkGlyphName,
} from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { SEASONS, WEATHERS } from "@/types/game-data";
import { LinkPreviewContext } from "./preview-context";
import type { BrowseLink, BrowseValue } from "./types";

export type ValueVariant = "cell" | "stack" | "plate" | "card";

function SlotStrip<T extends MarkGlyphName>({
  all,
  active,
  label,
  small,
}: {
  all: readonly T[];
  active: readonly T[];
  label: string;
  small: boolean;
}) {
  const slot = small ? "size-3! sm:size-[13px]!" : "size-4!";
  return (
    <span
      title={label}
      className={cn(
        "inline-flex shrink-0 items-center align-middle text-ink",
        small ? "gap-0 sm:gap-px" : "gap-px",
      )}
    >
      {all.map((name) =>
        active.includes(name) ? (
          <MarkGlyph key={name} name={name} className={cn(slot, small && "[stroke-width:2.2]")} />
        ) : (
          <span key={name} aria-hidden className={cn("inline-flex items-center justify-center", slot)}>
            <span className="size-[3px] rounded-full bg-rule-strong" />
          </span>
        ),
      )}
      <span className="sr-only">{label}</span>
    </span>
  );
}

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

export interface BrowseValueViewProps {
  value: BrowseValue;
  variant?: ValueVariant;
  className?: string;
}

export function BrowseValueView({ value, variant = "cell", className }: BrowseValueViewProps) {
  const bs = useTranslations("browse");
  const t = useTranslations();
  const compact = variant === "plate" || variant === "stack";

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
      return <span className={className}>{value.text}</span>;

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
      if (variant === "card") {
        if (any) return <Mark glyph="any" label={anyLabel} className={className} />;
        return (
          <span className={cn("inline-flex flex-wrap justify-end gap-x-2.5 gap-y-0.5", className)}>
            {active.map((name) => (
              <Mark key={name} glyph={name} label={word(name)} />
            ))}
          </span>
        );
      }
      return (
        <SlotStrip
          all={all}
          active={active}
          label={any ? anyLabel : active.map(word).join(", ")}
          small={compact}
        />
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
                <span className="truncate">{link.label}</span>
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
          <span title={names} className={cn("flex min-w-0 items-baseline", className)}>
            <span aria-hidden className="truncate">
              {value.links[0].label}
            </span>
            {value.links.length > 1 && (
              <span aria-hidden className="shrink-0 pl-1 tabular-nums">
                +{value.links.length - 1}
              </span>
            )}
            <span className="sr-only">{names}</span>
          </span>
        );
      }
      return <span className={className}>{names}</span>;
    }

    case "unknown":
      return <UnknownSlip className={className} />;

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
  return value !== undefined && value.type !== "none";
}
