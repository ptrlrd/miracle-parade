import { Fragment, type ReactNode } from "react";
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
import { HoverCard } from "./HoverCard";
import { PreviewBody } from "./sections";

export interface Fact {
  label: string;
  value: ReactNode;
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
  return (
    <dl
      className={cn(
        "flex flex-wrap gap-0.5 overflow-hidden",
        !bare && "rounded-ctl border-2 border-section-bright bg-section-bright",
        className,
      )}
    >
      {facts.map((fact) => (
        <div
          key={fact.label}
          className={cn("min-w-0 flex-[1_1_8.5rem] py-2.5", bare ? "pr-3.5" : "bg-paper px-3.5")}
        >
          <dt className="text-fine font-extrabold text-section-text">{fact.label}</dt>
          <dd className="mt-0.5 font-display text-lead leading-snug font-extrabold break-words">{fact.value}</dd>
        </div>
      ))}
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
          <span className="absolute -right-1.5 -bottom-1 rounded-full border-2 border-paper bg-section-bright px-1.5 text-fine leading-5 font-extrabold text-ink tabular-nums">
            ×{part.qty}
          </span>
        )}
      </span>
      <span className="mt-1.5 line-clamp-3 text-fine leading-tight font-extrabold [overflow-wrap:anywhere]">
        {part.label}
      </span>
    </>
  );
  const shape = cn(
    "flex flex-col items-center text-center",
    big ? "w-[4.25rem] sm:w-[5.5rem]" : "w-[3.75rem] sm:w-[4.5rem]",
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
    <figure aria-label={label} className="max-w-full rounded-panel border-2 sm:w-fit sm:min-w-[min(100%,34rem)] border-section-bright bg-paper p-2.5 sm:p-4">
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
        <figcaption className="mt-3 border-t-2 border-dashed border-section-bright/60">{children}</figcaption>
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

const LONG_WORD = 11;

export function LovesRow({ title, entities, locale }: { title: string; entities: readonly Entity[]; locale: Locale }) {
  const names = entities.map((entity) => localize(entity.name, locale));
  const wide = names.some((name) => name.split(/[\s-]+/).some((word) => word.length > LONG_WORD));
  return (
    <div className="mt-3">
      <p className="infobox-sub mt-0!">{title}</p>
      <ul className={cn("mt-2 grid gap-x-1.5 gap-y-2", wide ? "grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))]" : "grid-cols-4")}>
        {entities.map((entity, index) => {
          const name = names[index];
          return (
            <li key={entity.id} className="min-w-0">
              <HoverCard card={<PreviewBody entity={entity} />}>
                <Link
                  href={entityHref(entity)}
                  className={cn(
                    "flex items-center gap-1 leading-tight font-extrabold text-ink hover:text-section-text",
                    wide ? "min-h-12 flex-row gap-2.5 text-left text-fine" : "flex-col text-center text-micro",
                  )}
                >
                  <IconTile entity={artSource(entity)} size="md" className="shrink-0" />
                  <span className="line-clamp-3 min-w-0 hyphens-auto [hyphenate-limit-chars:8_4_4] [overflow-wrap:anywhere]">
                    {name}
                  </span>
                </Link>
              </HoverCard>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
