import { getTranslations } from "next-intl/server";
import { DyeDot } from "@/app/components/data/visuals/DyeMark";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { getDataTable } from "@/lib/data-tables";
import { dyeCost, HAIR_DYE_TABLE, type DyeColor, type FlowerDye } from "@/lib/flower-dye";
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

export async function FlowerDyeBlock({ entity, dye, locale }: { entity: Entity; dye: FlowerDye; locale: Locale }) {
  const [t, table] = await Promise.all([getTranslations("flowerPage"), getDataTable(HAIR_DYE_TABLE).catch(() => null)]);
  const cost = dyeCost(table);
  return (
    <>
      <p className="max-w-measure">
        {t("dyeTier", { name: localize(entity.name, locale), article: articleFor(dye.tier.name), tier: dye.tier.name })}
      </p>
      {cost && <p className="max-w-measure">{t("dyeAmount", { ...cost })}</p>}
      <table className="mt-3 w-full max-w-[28rem] text-small">
        <thead>
          <tr className="border-b border-line-strong text-left text-muted">
            <th scope="col" className="py-2 pr-4 font-extrabold">
              {t("dyePartner", { color: dye.color.name })}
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
