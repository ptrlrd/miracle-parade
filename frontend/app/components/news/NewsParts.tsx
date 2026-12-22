import type { ReactNode } from "react";
import { IconTile } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import type { SiteFormatter } from "@/i18n/format";
import type { Locale } from "@/i18n/locales";
import type { NewsKeyDate, NewsReward } from "@/lib/api";
import { entityHref } from "@/lib/entity-links";
import { inEnglish, localize } from "@/lib/localize";
import { pacificRange } from "@/lib/pacific";
import { artSource } from "@/lib/placeholder-art";
import type { Entity } from "@/types/game-data";

export function EntityLink({
  entity,
  locale,
  amount,
}: {
  entity: Entity;
  locale: Locale;
  amount?: ReactNode;
}) {
  return (
    <Link
      href={entityHref(entity)}
      className="link flex min-h-11 min-w-0 items-center gap-2.5 py-1 font-bold"
    >
      <IconTile entity={artSource(entity)} size="sm" />
      <span className="min-w-0 [overflow-wrap:anywhere]">{localize(entity.name, locale)}</span>
      {amount}
    </Link>
  );
}

export function RelatedList({
  entities,
  locale,
}: {
  entities: readonly Entity[];
  locale: Locale;
}) {
  return (
    <ul className="grid gap-x-4 sm:grid-cols-2">
      {entities.map((entity) => (
        <li key={entity.id} className="min-w-0">
          <EntityLink entity={entity} locale={locale} />
        </li>
      ))}
    </ul>
  );
}

export function RewardList({
  rewards,
  entities,
  locale,
  format,
}: {
  rewards: readonly NewsReward[];
  entities: ReadonlyMap<string, Entity>;
  locale: Locale;
  format: SiteFormatter;
}) {
  return (
    <ul className="flex flex-col">
      {rewards.map((reward, at) => {
        const entity = reward.entityId ? entities.get(reward.entityId) : undefined;
        const amount =
          reward.amount === undefined ? null : (
            <span className="font-normal whitespace-nowrap tabular-nums text-muted">
              ×{typeof reward.amount === "number" ? format.number(reward.amount) : reward.amount}
            </span>
          );
        if (entity) {
          return (
            <li key={`${reward.entityId}-${at}`} className="min-w-0">
              <EntityLink entity={entity} locale={locale} amount={amount} />
            </li>
          );
        }
        if (!reward.text) return null;
        return (
          <li
            key={`text-${at}`}
            className="flex min-h-11 items-center gap-2 py-1"
            lang={inEnglish(reward.text, locale) ? "en" : undefined}
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">{localize(reward.text, locale)}</span>
            {amount}
          </li>
        );
      })}
    </ul>
  );
}

export function KeyDateList({
  dates,
  locale,
  format,
}: {
  dates: readonly NewsKeyDate[];
  locale: Locale;
  format: SiteFormatter;
}) {
  return (
    <dl className="flex flex-col gap-3">
      {dates.map((date, at) => (
        <div key={`${date.start}-${at}`} className="min-w-0">
          <dt
            className="font-extrabold [overflow-wrap:anywhere]"
            lang={inEnglish(date.label, locale) ? "en" : undefined}
          >
            {localize(date.label, locale)}
          </dt>
          <dd className="text-small tabular-nums">
            {pacificRange(format, date.start, date.end)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
