import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { getSiteFormatter } from "@/i18n/server-format";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { resolveRef } from "@/lib/api";
import { entityHref } from "@/lib/entity-links";
import type { DishCooking, DishEffect, DishFeast } from "@/lib/dish-cooking";
import { localize } from "@/lib/localize";
import type { LeafTone } from "@/app/components/ui";
import { SubHeading } from "./sections";

export interface DishCookingSection {
  id: string;
  title: string;
  tone: LeafTone;
  body: ReactNode;
}

async function EffectBody({ effect, others }: { effect: DishEffect; others: ReactNode }) {
  const [t, format] = await Promise.all([getTranslations("dish"), getSiteFormatter()]);
  return (
    <>
      <dl className="grid gap-3">
        {effect.name && (
          <div>
            <dt className="font-display text-lead font-extrabold">{effect.name}</dt>
            <dd className="mt-1 max-w-measure">
              {effect.chance !== null && <p>{t("eatChance", { chance: format.number(effect.chance) })}</p>}
              {effect.what && <p>{effect.what}</p>}
              {effect.length && <p className="text-muted">{t("effectLasts", { length: effect.length })}</p>}
            </dd>
          </div>
        )}
        {effect.gift && (
          <div>
            <dt className="font-display text-lead font-extrabold">{effect.gift}</dt>
            <dd className="mt-1 max-w-measure">
              {effect.giftChance !== null ? (
                <p>{t("giftChance", { chance: format.number(effect.giftChance) })}</p>
              ) : (
                <p>{t("giftOnly")}</p>
              )}
            </dd>
          </div>
        )}
      </dl>
      {others && (
        <div className="mt-6">
          <SubHeading>{t("otherEffectTitle")}</SubHeading>
          {others}
        </div>
      )}
    </>
  );
}

async function FeastBody({ feast, locale }: { feast: DishFeast; locale: Locale }) {
  const [t, found] = await Promise.all([
    getTranslations("dish"),
    feast.feast?.ref ? resolveRef({ kind: "recipe", id: feast.feast.ref }).catch(() => null) : Promise.resolve(null),
  ]);
  return (
    <>
      {feast.isFeast ? (
        <p className="max-w-measure">{t("feastIs", { type: feast.type })}</p>
      ) : (
        found && (
          <p className="max-w-measure">
            {t.rich("feastLead", {
              type: feast.type,
              feast: () => (
                <Link href={entityHref(found)} className="link font-extrabold">
                  {localize(found.name, locale)}
                </Link>
              ),
            })}
          </p>
        )
      )}
      <p className="mt-3 max-w-measure">{t("feastChanceGrows")}</p>
      <p className="tap-links mt-3 flex flex-wrap gap-x-5 gap-y-1 text-small">
        <Link href="/recipes#miracle-feast-chance" className="link font-extrabold">
          {t("feastChanceLink")}
        </Link>
        <Link href="/recipes#miracle-feasts" className="link font-extrabold">
          {t("feastAll")}
        </Link>
      </p>
    </>
  );
}

export async function dishCookingSections(
  cooking: DishCooking,
  locale: Locale,
  others: ReactNode = null,
): Promise<DishCookingSection[]> {
  const t = await getTranslations("dish");
  return [
    ...(cooking.effect
      ? [
          {
            id: "effect",
            title: t("effectTitle"),
            tone: "recipes" as const,
            body: <EffectBody effect={cooking.effect} others={others} />,
          },
        ]
      : []),
    ...(cooking.feast
      ? [
          {
            id: "feast",
            title: t("feastTitle"),
            tone: "recipes" as const,
            body: <FeastBody feast={cooking.feast} locale={locale} />,
          },
        ]
      : []),
  ];
}
