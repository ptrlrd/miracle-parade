import { getLocale, getTranslations } from "next-intl/server";
import { PartTable } from "@/app/components/entity/data-sections";
import { IconTile } from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { listEntities, resolveRefs } from "@/lib/api";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import type { Entity, Neighbor } from "@/types/game-data";

const ROWS_SHOWN = 8;

export async function neighborsWithHouseRequest(): Promise<Neighbor[]> {
  const neighbors = await listEntities("neighbor").catch(() => []);
  return neighbors.filter((neighbor): neighbor is Neighbor => neighbor.kind === "neighbor" && Boolean(neighbor.houseRequest?.value));
}

function Piece({ entity, locale, note }: { entity: Entity; locale: Locale; note?: string }) {
  return (
    <span className="flex items-center gap-2">
      <IconTile entity={entity} size="sm" />
      <span className="flex min-w-0 flex-col">
        <Link href={entityHref(entity)} className="link tap font-bold">
          {localize(entity.name, locale)}
        </Link>
        {note && <span className="text-fine text-muted tabular-nums">{note}</span>}
      </span>
    </span>
  );
}

export async function HouseRequestTable({ neighbors }: { neighbors: Neighbor[] }) {
  const [locale, t, dough, common] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations("neighborRules"),
    getTranslations("crafting"),
    getTranslations("common"),
  ]);
  const pieces = await resolveRefs(
    neighbors.flatMap((neighbor) => {
      const request = neighbor.houseRequest?.value;
      return request ? [request.buy.entity, request.craft.entity] : [];
    }),
  );
  const byId = new Map(pieces.map((piece) => [piece.id, piece]));
  const number = new Intl.NumberFormat(HTML_LANG[locale]);
  const rows = neighbors.flatMap((neighbor) => {
    const request = neighbor.houseRequest?.value;
    if (!request) return [];
    const buy = byId.get(request.buy.entity.id);
    const craft = byId.get(request.craft.entity.id);
    return [
      [
        <Link key="n" href={`${entityHref(neighbor)}#house-setup`} className="link tap">
          {localize(neighbor.name, locale)}
        </Link>,
        buy ? <Piece entity={buy} locale={locale} note={`${number.format(request.buy.price)} ${dough("dough")}`} /> : null,
        craft ? <Piece entity={craft} locale={locale} /> : null,
      ],
    ];
  });
  return (
    <PartTable
      columns={[{ label: t("houseColNeighbor"), wide: true }, { label: t("houseColBuy"), half: true }, { label: t("houseColCraft"), half: true }]}
      dense
      rows={rows}
      limit={ROWS_SHOWN}
      showAll={common("showAllRows", { count: rows.length })}
    />
  );
}
