import type { ReactNode } from "react";
import { Tag } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { localize } from "@/lib/localize";
import { tagHref, tagIsShared, tagName, tagsOf, typeLine, type TagDictionary, type TagSegment } from "@/lib/tags";
import type {
  Clothing,
  Currency,
  EntityRef,
  Field,
  Furniture,
  FurnitureSet,
  Localized,
  SourceLine,
  TagId,
} from "@/types/game-data";
import type { InfoRow } from "./sections";

export interface GameInfoLabels {
  color: string;
  material: string;
  style: string;
  sources: string;
  footprint: string;
  footprintValue: string;
  sourcePrice: string;
}

export interface ListChoice {
  furniture: string;
  clothing: string;
}

export function TagList({
  ids,
  dictionary,
  locale,
  prefer,
  choice,
}: {
  ids: readonly TagId[];
  dictionary: TagDictionary;
  locale: Locale;
  prefer?: TagSegment;
  choice?: ListChoice;
}) {
  if (ids.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {ids.map((id) => {
        const href = tagHref(id, prefer);
        const name = tagName(dictionary, id, locale);
        if (!prefer && choice && tagIsShared(id)) {
          return (
            <li key={id} className="inline-flex min-h-8 items-center gap-1.5">
              <Tag>{name}</Tag>
              <Link href={tagHref(id, "furniture") ?? "/furniture"} className="link text-fine">
                {choice.furniture}
              </Link>
              <Link href={tagHref(id, "clothing") ?? "/clothing"} className="link text-fine">
                {choice.clothing}
              </Link>
            </li>
          );
        }
        return (
          <li key={id}>
            {href ? (
              <Link href={href} className="inline-flex min-h-8 items-center">
                <Tag>{name}</Tag>
              </Link>
            ) : (
              <Tag>{name}</Tag>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function SourceList({
  lines,
  locale,
  labels,
  formatNumber,
}: {
  lines: readonly SourceLine[];
  locale: Locale;
  labels: GameInfoLabels;
  formatNumber: (value: number) => string;
}) {
  return (
    <ul className="flex flex-col gap-1">
      {lines.map((line, at) => (
        <li key={at}>
          {line.price !== undefined && line.currency
            ? labels.sourcePrice
                .replace("{source}", localize(line.label, locale))
                .replace("{price}", formatNumber(line.price))
                .replace("{currency}", localize(line.currency, locale))
            : localize(line.label, locale)}
        </li>
      ))}
    </ul>
  );
}

type Described = Clothing | Furniture;

export function gameInfo(
  entity: Described | FurnitureSet,
  dictionary: TagDictionary,
  locale: Locale,
  labels: GameInfoLabels,
  formatNumber: (value: number) => string,
): { rows: InfoRow[]; lead: ReactNode } {
  const rows: InfoRow[] = [];
  const tagRow = (label: string, field: Field<TagId[]> | undefined) => {
    const ids = tagsOf(field);
    if (ids.length > 0) {
      rows.push({ label, value: <TagList ids={ids} dictionary={dictionary} locale={locale} prefer={entity.kind === "clothing" ? "clothing" : "furniture"} />, translated: true });
    }
  };
  if (entity.kind !== "furniture-set") {
    tagRow(labels.color, entity.colors);
    tagRow(labels.material, entity.materials);
    if (entity.kind === "clothing") tagRow(labels.style, entity.styles);
    if (entity.kind === "furniture" && entity.footprint?.value) {
      const { w, h } = entity.footprint.value;
      rows.push({
        label: labels.footprint,
        value: labels.footprintValue.replace("{w}", String(w)).replace("{h}", String(h)),
        translated: true,
      });
    }
  }
  const sources = entity.sources?.value ?? [];
  if (sources.length > 0) {
    rows.push({
      label: labels.sources,
      value: <SourceList lines={sources} locale={locale} labels={labels} formatNumber={formatNumber} />,
      translated: true,
    });
  }
  if (entity.kind === "furniture-set") return { rows, lead: null };

  const line = typeLine(entity, dictionary, locale);
  const flavor = entity.flavor?.value as Localized | null | undefined;
  const flavorText = flavor?.[locale];
  const description = localize(entity.description, locale);
  const lead =
    line || flavorText || description ? (
      <div className="flex max-w-2xl flex-col gap-2">
        {line && <p className="text-small font-extrabold text-muted">{line}</p>}
        {description && <p>{description}</p>}
        {flavorText && <p className="whitespace-pre-line italic text-muted">{flavorText}</p>}
      </div>
    ) : null;
  return { rows, lead };
}

export interface CurrencyFacts {
  inGame: string[];
  help: string[];
  obtain: string[];
  uses: { label: string; entity?: EntityRef }[];
  seasonEnd: { warning: string; message: string; to: EntityRef } | null;
}

function paragraphs(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export function currencyFacts(entity: Currency, locale: Locale): CurrencyFacts {
  const end = entity.seasonEnd?.value;
  return {
    inGame: paragraphs(localize(entity.gameDescription?.value, locale)),
    help: (entity.gameHelp?.value ?? []).flatMap((text) => paragraphs(localize(text, locale))),
    obtain: (entity.sources?.value ?? []).map((line) => localize(line.label, locale)).filter(Boolean),
    uses: (entity.usedFor?.value ?? []).map((line) => ({
      label: localize(line.label, locale),
      ...(line.entity ? { entity: line.entity } : {}),
    })),
    seasonEnd: end
      ? { warning: localize(end.warning, locale), message: localize(end.message, locale), to: end.convertsTo }
      : null,
  };
}
