import { Fragment, type ReactNode } from "react";
import { getFormatter, getTranslations } from "next-intl/server";
import { IconTile } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { listEntities } from "@/lib/api";
import { classHref } from "@/lib/creature-class";
import { fitPools, relatedDishes, slotFits, type DishSlot, type SlotFit } from "@/lib/dish-page";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import { DOUGH_ICON } from "@/lib/site";
import type { Entity, Recipe } from "@/types/game-data";
import type { DishData } from "./dish-data";

function PlainLink({ entity, locale, price }: { entity: Entity; locale: Locale; price?: string }) {
  return (
    <Link href={entityHref(entity)} className="link inline-flex min-h-9 items-center gap-2">
      <IconTile entity={artSource(entity)} size="xs" />
      <span>{localize(entity.name, locale)}</span>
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

function sellPrice(entity: Entity): number | null {
  return "sellPrice" in entity ? (entity.sellPrice?.value ?? null) : null;
}

export async function DishIngredients({
  recipe,
  dish,
  locale,
}: {
  recipe: Recipe;
  dish: DishData;
  locale: Locale;
}) {
  const [t, format, crops, forage] = await Promise.all([
    getTranslations(),
    getFormatter(),
    listEntities("crop"),
    listEntities("forage"),
  ]);
  const pools = fitPools([...crops, ...forage]);
  const priced = (entity: Entity) => {
    const price = sellPrice(entity);
    return price === null ? undefined : format.number(price);
  };
  const body = (slot: DishSlot, fit: SlotFit, name: string) => {
    if (fit.source === "unknown") return <p className="text-muted">{t("dish.unknownSlot", { name })}</p>;
    return (
      <>
        <LinkList>
          {fit.fits.map((entity) => (
            <li key={entity.id}>
              <PlainLink entity={entity} locale={locale} price={priced(entity)} />
            </li>
          ))}
          {fit.classKey && fit.total > fit.fits.length && (
            <li className="inline-flex min-h-9 items-center">
              <Link href={classHref(fit.classKey)} className="link font-extrabold">
                {t("dish.seeAll", { count: fit.total })}
              </Link>
            </li>
          )}
        </LinkList>
        {fit.partial && <p className="text-fine text-muted">{t("dish.atLeast")}</p>}
        {slot.grade && fit.gradeUnknown && (
          <p className="text-fine text-muted">
            {t("dish.needsGrade", { grade: t(`common.tiers.${slot.grade}`) })}
          </p>
        )}
      </>
    );
  };
  return (
    <dl className="grid gap-3" data-dish={recipe.id}>
      {dish.slots.map((slot, at) => {
        const fits = slotFits(slot, dish.slots, dish.fitting, pools);
        return (
          <div key={at} className="border-t-2 border-dashed border-line pt-3 first:border-t-0 first:pt-0">
            <dt className="font-display text-lead font-extrabold">
              {slot.label}
              {slot.qty > 1 && <span className="tabular-nums"> ×{slot.qty}</span>}
            </dt>
            <dd className="mt-1">
              {fits.map((fit, option) => (
                <Fragment key={fit.option}>
                  {fits.length > 1 && <p className="mt-1 font-extrabold">{slot.names[option]}</p>}
                  {body(slot, fit, slot.names[option] ?? fit.option)}
                </Fragment>
              ))}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export async function loadRelated(recipe: Recipe, locale: Locale): Promise<Recipe[]> {
  const recipes = await listEntities("recipe");
  return relatedDishes(
    recipe,
    recipes.filter((other) => other.materials.length === 0),
    locale,
  );
}

export function DishLinks({ entities, locale }: { entities: readonly Entity[]; locale: Locale }) {
  return (
    <LinkList>
      {entities.map((other) => (
        <li key={other.id}>
          <PlainLink entity={other} locale={locale} />
        </li>
      ))}
    </LinkList>
  );
}
