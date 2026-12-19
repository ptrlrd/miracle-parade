import type { Locale } from "@/i18n/locales";
import { listEntities } from "@/lib/api";
import { getDataTable, getModelIndex } from "@/lib/data-tables";
import type { PlannerPiece, Surface } from "@/lib/house-plan";
import { localize } from "@/lib/localize";
import { doughPrices } from "@/lib/shop-listing";
import type { ExtraDetail, Localized } from "@/types/game-data";

const PLAIN_ID = /^furniture\.([A-Za-z0-9]+)$/;
const SURFACE_TYPES: Record<string, Surface> = { Flooring: "floor", Wall: "wall" };
const RARITY_WEIGHT: Record<string, number> = { Common: 1, Uncommon: 2 };
const RARE_WEIGHT = 4;

function detail(extra: ExtraDetail[] | undefined, label: string): string {
  return extra?.find((row) => row.label.eng === label)?.value.eng ?? "";
}

function listed(text: string): string[] {
  return text
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
}

export async function getPlannerPieces(locale: Locale): Promise<PlannerPiece[]> {
  const pieces: PlannerPiece[] = [];
  const [entities, models, shops] = await Promise.all([
    listEntities("furniture"),
    getModelIndex(),
    getDataTable("shops"),
  ]);
  const prices = doughPrices(shops, locale);
  for (const entity of entities) {
    const id = PLAIN_ID.exec(entity.id)?.[1];
    const size = entity.size.value;
    if (!id || !size) continue;
    const price = prices.get(entity.id);
    const surface = SURFACE_TYPES[detail(entity.extra, "Type")];
    const quality = detail(entity.extra, "Quality");
    const colors = listed(detail(entity.extra, "Color"));
    const materials = listed(detail(entity.extra, "Material"));
    pieces.push({
      id,
      name: localize(entity.name, locale),
      slug: entity.slug,
      category: entity.category,
      w: size.w,
      h: size.h,
      ...(entity.icon ? { icon: entity.icon } : {}),
      ...(typeof price === "number" ? { price } : {}),
      ...(models.has(entity.id) ? { model: true } : {}),
      ...(surface ? { surface } : {}),
      ...(entity.setTheme.value ? { set: entity.setTheme.value } : {}),
      ...(colors.length > 0 ? { colors } : {}),
      ...(materials.length > 0 ? { materials } : {}),
      ...(quality ? { rarity: RARITY_WEIGHT[quality] ?? RARE_WEIGHT } : {}),
    });
  }
  return pieces;
}

export async function getHouseNames(locale: Locale): Promise<Record<number, string>> {
  const names: Record<number, string> = {};
  const table = await getDataTable("upgrades");
  for (const section of table?.sections ?? []) {
    for (const row of section.rows) {
      const { level, house } = row as { level?: unknown; house?: unknown };
      if (typeof level !== "number" || !house || typeof house !== "object" || Array.isArray(house)) continue;
      const name = localize(house as Localized, locale);
      if (name && !(level in names)) names[level] = name;
    }
  }
  return names;
}
