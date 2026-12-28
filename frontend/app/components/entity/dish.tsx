import { Fragment, type ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { getSiteFormatter } from "@/i18n/server-format";
import { IconTile } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import type { Voices } from "@/i18n/voices";
import type { LeadLine } from "@/lib/lead-line";
import { Link } from "@/i18n/navigation";
import { classHref } from "@/lib/creature-class";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import { dishFills } from "@/lib/dish-slots";
import { slotContents } from "@/lib/produce-meat";
import { slotSentence } from "@/lib/slot-sentence";
import { DOUGH_ICON } from "@/lib/site";
import { sayLine } from "./LeadLines";
import { joinList } from "./sections";
import { Spoken } from "./Spoken";
import type { DishDetails, DishOption, DishSlot, EntryLink } from "@/types/game-data";

function PlainLink({ entry, locale, price }: { entry: EntryLink; locale: Locale; price?: string }) {
  return (
    <Link href={entityHref(entry)} className="link inline-flex min-h-11 items-center gap-2 sm:min-h-9">
      <IconTile entity={artSource(entry)} size="xs" />
      <span>{localize(entry.name, locale)}</span>
      {price && (
        <span className="inline-flex items-center gap-1 font-sans text-fine font-bold text-muted tabular-nums">
          {price}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={DOUGH_ICON} alt="" loading="lazy" decoding="async" className="size-3.5 flex-none" />
        </span>
      )}
    </Link>
  );
}

function LinkList({ children }: { children: ReactNode }) {
  return <ul className="flex flex-wrap gap-x-5 gap-y-0.5">{children}</ul>;
}

export async function DishIngredients({
  dish,
  locale,
  say,
  sources,
}: {
  dish: DishDetails;
  locale: Locale;
  say: Voices["say"];
  sources?: ReadonlyMap<string, readonly LeadLine[]>;
}) {
  const [t, format] = await Promise.all([getTranslations(), getSiteFormatter()]);
  const body = (slot: DishSlot, option: DishOption) => {
    const takes = option.expandable ? null : slotContents(option.name.eng ?? "");
    if (takes) {
      const key = slotSentence(takes, dish.cookware?.eng);
      const [accepts, plain] = [say(key), say("dish.slotAnyGrade")];
      return (
        <p className="max-w-measure text-muted">
          {takes.grade && `${t("dish.takesGrade", { grade: t(`common.tiers.${takes.grade}`) })} `}
          <Spoken locale={accepts.locale}>{accepts.t(key)}</Spoken>
          {!takes.grade && (
            <>
              {" "}
              <Spoken locale={plain.locale}>{plain.t("dish.slotAnyGrade")}</Spoken>
            </>
          )}
        </p>
      );
    }
    if (!option.expandable) {
      return <p className="text-muted">{t("dish.unknownSlot", { name: localize(option.name, locale) })}</p>;
    }
    return (
      <>
        <LinkList>
          {option.fits.map((entry) => (
            <li key={entry.id}>
              <PlainLink
                entry={entry}
                locale={locale}
                price={entry.sellPrice === undefined ? undefined : format.number(entry.sellPrice)}
              />
            </li>
          ))}
          {option.classKey && option.count > option.fits.length && (
            <li className="inline-flex min-h-11 items-center sm:min-h-9">
              <Link href={classHref(option.classKey)} className="link tap font-extrabold">
                {t("dish.seeAll", { count: option.count })}
              </Link>
            </li>
          )}
        </LinkList>
        {(sources?.get(option.name.eng ?? "") ?? []).length > 0 && (
          <p className="mt-1 max-w-measure text-small text-muted">
            {sources!.get(option.name.eng ?? "")!.map((line, at) => (
              <Fragment key={at}>
                {at > 0 && " "}
                {sayLine(line, say, locale)}
              </Fragment>
            ))}
          </p>
        )}
        {option.partial && <p className="text-fine text-muted">{t("dish.atLeast")}</p>}
        {slot.grade && option.count === 0 && (
          <p className="text-fine text-muted">
            {t("dish.needsGrade", { grade: t(`common.tiers.${slot.grade}`) })}
          </p>
        )}
      </>
    );
  };
  return (
    <dl className="grid gap-3">
      {dish.slots.map((slot, at) => (
        <div key={at} className="border-t border-line pt-3 first:border-t-0 first:pt-0">
          <dt className="font-display text-lead font-extrabold">{localize(slot.label, locale)}</dt>
          <dd className="mt-1">
            {slot.options.map((option, index) => (
              <Fragment key={index}>
                {slot.options.length > 1 && (
                  <p className="mt-1 font-extrabold">{localize(option.name, locale)}</p>
                )}
                {body(slot, option)}
              </Fragment>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const FILL_LINE = {
  cheapest: { capped: "dish.cheapestRegular", plain: "dish.cheapestFill" },
  dearest: { capped: "dish.dearestPlump", plain: "dish.dearestFill" },
} as const;

export function DishFills({ dish, say }: { dish: DishDetails; say: Voices["say"] }) {
  const fills = dishFills(dish.sellPriceRange);
  if (fills.length === 0) return null;
  return (
    <div className="mt-4 grid max-w-measure gap-1.5 border-t border-line pt-3">
      {fills.map(({ end, picks, price, capped }) => {
        const key = FILL_LINE[end][capped ? "capped" : "plain"];
        const { t, locale, format } = say(key);
        return (
          <p key={end} className="prose-links">
            {t.rich(key, {
              b: (chunks) => <b className="font-extrabold">{chunks}</b>,
              items: () =>
                joinList(
                  locale,
                  picks.map(({ entry, qty }) => (
                    <>
                      <Link href={entityHref(entry)} className="link tap">
                        {localize(entry.name, locale)}
                      </Link>
                      {qty > 1 && ` ×${qty}`}
                    </>
                  )),
                ),
              price: format.number(price),
              currency: t("profit.dough"),
            })}
          </p>
        );
      })}
    </div>
  );
}

export function DishLinks({ entities, locale }: { entities: readonly EntryLink[]; locale: Locale }) {
  return (
    <LinkList>
      {entities.map((other) => (
        <li key={other.id}>
          <PlainLink entry={other} locale={locale} />
        </li>
      ))}
    </LinkList>
  );
}
