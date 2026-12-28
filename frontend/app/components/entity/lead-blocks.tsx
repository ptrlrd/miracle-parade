import { Fragment, type ReactNode } from "react";
import { Cake, Clock, Cloud, Coins, CookingPot, Gift, Hourglass, Leaf, MapPin, Ruler, ShoppingBag, Sprout, Star, Tag } from "lucide-react";
import { Icon } from "@/app/components/shell/icons";
import { IconTile } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import type { ArtSource } from "@/lib/placeholder-art";
import { artSource } from "@/lib/placeholder-art";
import type { Entity } from "@/types/game-data";

const FACT_ICONS = {
  pin: MapPin,
  leaf: Leaf,
  clock: Clock,
  cloud: Cloud,
  ruler: Ruler,
  sprout: Sprout,
  hourglass: Hourglass,
  coin: Coins,
  bag: ShoppingBag,
  gift: Gift,
  star: Star,
  tag: Tag,
  pot: CookingPot,
  cake: Cake,
} as const;

export type FactIcon = keyof typeof FACT_ICONS;

export interface Fact {
  label: string;
  value: ReactNode;
  icon?: FactIcon;
  wide?: boolean;
}

export function FactStrip({
  facts,
  bare = false,
  className,
}: {
  facts: Fact[];
  bare?: boolean;
  className?: string;
}) {
  if (facts.length === 0) return null;
  if (bare) {
    return (
      <dl className={cn("flex flex-wrap gap-x-6 gap-y-1", className)}>
        {facts.map((fact) => (
          <div key={fact.label} className="min-w-0 flex-[0_1_auto] py-2">
            <dt className="flex items-center gap-2 text-small font-bold text-muted">
              {fact.icon && (() => {
                const Glyph = FACT_ICONS[fact.icon];
                return <Glyph aria-hidden className="size-5 flex-none text-lantern-text" strokeWidth={1.75} />;
              })()}
              {fact.label}
            </dt>
            <dd className={cn("tap-links mt-0.5 font-display text-lead leading-snug font-semibold break-words", fact.icon && "pl-7")}>{fact.value}</dd>
          </div>
        ))}
      </dl>
    );
  }
  return (
    <dl
      className={cn(
        "grid grid-cols-2 items-start gap-x-4 lg:items-center gap-y-5 lg:flex lg:flex-wrap lg:gap-x-9 lg:gap-y-4",
        className,
      )}
    >
      {facts.map((fact, at) => {
        const Glyph = FACT_ICONS[fact.icon ?? "star"];
        const lead = at === 0;
        return (
          <div
            key={fact.label}
            className={cn(
              "min-w-0",
              lead ? "col-span-2 rounded-callout bg-lantern-wash p-4 text-ink lg:flex-[1.7_1_17rem]" : "lg:flex-[1_1_8rem]",
              fact.wide && "col-span-2",
            )}
          >
            <dt className={cn("flex items-start gap-3 text-small font-bold", lead ? "text-ink" : "text-muted")}>
              <Glyph aria-hidden className="size-6 flex-none text-lantern-text" strokeWidth={1.75} />
              <span className="pt-0.5">{fact.label}</span>
            </dt>
            <dd
              className={cn(
                "tap-links pl-9 font-display leading-tight font-semibold break-words",
                lead ? "mt-1 text-[1.625rem] hyphens-auto [hyphenate-limit-chars:12_5_5] sm:text-[1.75rem]" : "mt-0.5 text-[1.25rem]",
              )}
            >
              {fact.value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export interface FormulaPart {
  key: string;
  label: string;
  art?: ArtSource;
  href?: string;
  qty?: number;
}

function FormulaTile({ part, big = false }: { part: FormulaPart; big?: boolean }) {
  const body = (
    <>
      <span className="relative">
        <IconTile
          entity={part.art}
          size={big ? "xl" : "lg"}
          className={big ? "size-[3.75rem] sm:size-[4.5rem]" : "size-12 border-2 sm:size-[3.75rem] sm:border-[3px]"}
        />
        {part.qty !== undefined && part.qty > 1 && (
          <span className="absolute -right-1.5 -bottom-1 rounded-tag bg-lantern px-1.5 text-fine leading-5 font-extrabold text-lantern-ink tabular-nums">
            ×{part.qty}
          </span>
        )}
      </span>
      <span className="mt-1.5 w-full text-fine leading-tight font-extrabold hyphens-auto [overflow-wrap:anywhere]">
        {part.label}
      </span>
    </>
  );
  const shape = cn(
    "flex flex-col items-center text-center",
    big ? "w-[5rem] sm:w-[6rem]" : "w-[5rem] sm:w-[5.5rem]",
  );
  return part.href ? (
    <Link href={part.href} className={cn(shape, "rounded-ctl text-ink hover:text-section-text")}>
      {body}
    </Link>
  ) : (
    <span className={shape}>{body}</span>
  );
}

export function Formula({
  label,
  makes,
  inputs,
  output,
  children,
}: {
  label: string;
  makes: string;
  inputs: FormulaPart[];
  output: FormulaPart;
  children?: ReactNode;
}) {
  return (
    <figure aria-label={label} className="max-w-full rounded-panel bg-ground-deep p-3 sm:w-fit sm:min-w-[min(100%,34rem)] sm:p-4">
      <div className="flex flex-wrap items-start gap-x-0.5 gap-y-3 sm:gap-x-1">
        {inputs.map((part, at) => (
          <Fragment key={part.key}>
            {at > 0 && (
              <span
                aria-hidden
                className="mt-3 font-display text-subhead leading-none font-extrabold text-section-text sm:mt-4 sm:text-headline"
              >
                +
              </span>
            )}
            <FormulaTile part={part} />
          </Fragment>
        ))}
        <span className="mt-3.5 flex items-center px-0.5 text-section-text sm:mt-5 sm:px-1">
          <Icon name="arrow" className="size-5 sm:size-6" />
          <span className="sr-only">{makes}</span>
        </span>
        <FormulaTile part={output} big />
      </div>
      {children && (
        <figcaption className="mt-3 border-t border-line-strong">{children}</figcaption>
      )}
    </figure>
  );
}

export function entityPart(entity: Entity, locale: Locale, qty?: number): FormulaPart {
  return {
    key: entity.id,
    label: localize(entity.name, locale),
    art: artSource(entity),
    href: entityHref(entity),
    qty,
  };
}
