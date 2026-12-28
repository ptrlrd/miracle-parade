import { getTranslations } from "next-intl/server";
import { DyeDot } from "@/app/components/data/visuals/DyeMark";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { voices } from "@/i18n/voices";
import { getDataTable, type DataMention } from "@/lib/data-tables";
import { dyeCost, flowerDye, HAIR_DYE_TABLE, type DyeColor } from "@/lib/flower-dye";
import { localize } from "@/lib/localize";
import type { Entity } from "@/types/game-data";
import { articleFor } from "@/lib/where";

const HAIR_DYE_HREF = "/tools/flower-breeding#hair-dye";

function Named({ color, href }: { color: DyeColor; href?: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <DyeDot dye={color.key} className="size-5" />
      {href ? (
        <Link href={href} className="link tap">
          {color.name}
        </Link>
      ) : (
        <span className="font-bold">{color.name}</span>
      )}
    </span>
  );
}

export async function FlowerDyeBlock({
  entity,
  mentions,
  locale,
}: {
  entity: Entity;
  mentions: readonly DataMention[];
  locale: Locale;
}) {
  const [t, { say }, table] = await Promise.all([
    getTranslations("flowerPage"),
    voices(locale),
    getDataTable(HAIR_DYE_TABLE).catch(() => null),
  ]);
  const cost = dyeCost(table);
  const kind = say("flowerPage.dyeTier");
  const partner = say("flowerPage.dyePartner");
  const dye = flowerDye(mentions, locale);
  const tier = flowerDye(mentions, kind.locale)?.tier.name ?? "";
  if (!dye) return null;
  return (
    <>
      <p className="max-w-measure">
        {kind.t("flowerPage.dyeTier", { name: localize(entity.name, kind.locale), article: articleFor(tier), tier })}
      </p>
      {cost && <p className="max-w-measure">{t("dyeAmount", { ...cost })}</p>}
      <table className="mt-3 w-full max-w-[28rem] text-small">
        <thead>
          <tr className="border-b border-line-strong text-left text-muted">
            <th scope="col" className="py-2 pr-4 font-extrabold">
              {partner.t("flowerPage.dyePartner", { color: partner.locale === locale ? dye.color.name : dye.color.key })}
            </th>
            <th scope="col" className="py-2 font-extrabold">
              {t("dyeResult")}
            </th>
          </tr>
        </thead>
        <tbody>
          {dye.results.map(({ partner, dye: result }) => (
            <tr key={`${partner.key}-${result.key}`} className="h-11 border-b border-line">
              <th scope="row" className="py-1.5 pr-4 text-left font-normal">
                <Named color={partner} href={HAIR_DYE_HREF} />
              </th>
              <td className="py-1.5">
                <Named color={result} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
