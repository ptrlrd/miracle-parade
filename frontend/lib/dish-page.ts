import type { Locale } from "@/i18n/locales";
import type { DataCell, DataItem, DataTable } from "@/lib/data-tables";
import { ingredientClasses } from "@/lib/creature-class";
import { localize } from "@/lib/localize";
import type { Entity, ExtraDetail, Localized, Recipe } from "@/types/game-data";

export const COOKING_TABLE = "cooking";
export const BOND_TABLE = "bond-levels";
export const FITS_SHOWN = 6;
export const RELATED_SHOWN = 8;

const INGREDIENTS = "Ingredients";
const SECRET_LABEL = "Recipe";
const OBTAINED_LABEL = "Obtained from";
const CROP_LABEL = "Crop";
const TYPE_LABEL = "Type";
const GRADE = /\((Rare|Stellar)\)/i;
const COUNT = /[×x]\s*(\d+)\s*$/;
const RARITY_OF: Record<SlotGrade, number> = { rare: 2, stellar: 3 };
const WIDE_CLASSES: ReadonlySet<string> = new Set(["fruit", "fish", "seafood"]);

export type SlotGrade = "rare" | "stellar";

export interface DishSlot {
  label: string;
  options: string[];
  names: string[];
  grade: SlotGrade | null;
  qty: number;
}

export interface SlotFit {
  option: string;
  source: "class" | "named" | "typed" | "unknown";
  fits: Entity[];
  total: number;
  classKey?: string;
  gradeUnknown: boolean;
  partial: boolean;
}

export interface FitPools {
  named: Map<string, Entity>;
  families: Map<string, Entity[]>;
  typed: Map<string, Entity[]>;
}

export interface DishFacts {
  cookware?: Localized;
  chef?: number;
  price?: number;
  secret: boolean;
  obtained?: Localized;
}

function extraOf(extra: readonly ExtraDetail[] | undefined, label: string): Localized | undefined {
  return extra?.find((row) => row.label.eng === label)?.value;
}

function plain(text: string): string {
  return text.trim().toLowerCase();
}

function price(entity: Entity): number {
  const field = "sellPrice" in entity ? entity.sellPrice : undefined;
  return field?.value ?? Number.MAX_SAFE_INTEGER;
}

function cheapestFirst(entities: readonly Entity[]): Entity[] {
  return [...entities].sort((a, b) => price(a) - price(b) || a.catalogNo - b.catalogNo);
}

function items(cell: DataCell): DataItem[] {
  return Array.isArray(cell) ? cell : [];
}

function text(cell: DataCell): Localized | undefined {
  return cell && typeof cell === "object" && !Array.isArray(cell) ? cell : undefined;
}

export function dishSlots(recipe: Recipe, locale: Locale): DishSlot[] {
  const listed = extraOf(recipe.extra, INGREDIENTS);
  const english = (listed?.eng ?? "").split("+").map((part) => part.trim()).filter(Boolean);
  const local = localize(listed, locale).split("+").map((part) => part.trim()).filter(Boolean);
  const aligned = local.length === english.length;
  return english.map((part, at) => {
    const grade = part.match(GRADE)?.[1]?.toLowerCase() as SlotGrade | undefined;
    const qty = Number(part.match(COUNT)?.[1] ?? 1);
    const options = part
      .replace(GRADE, "")
      .replace(COUNT, "")
      .split("/")
      .map((name) => name.trim())
      .filter(Boolean);
    const shown = aligned
      ? local[at]
          .replace(/[(（][^()（）]*[)）]\s*$/, "")
          .replace(COUNT, "")
          .split(/[/／]/)
          .map((name) => name.trim())
          .filter(Boolean)
      : [];
    return {
      label: aligned ? local[at] : part,
      options,
      names: shown.length === options.length && (grade ? local[at] !== shown[0] : true) ? shown : options,
      grade: grade ?? null,
      qty,
    };
  });
}

export function fitPools(entities: readonly Entity[]): FitPools {
  const pools: FitPools = { named: new Map(), families: new Map(), typed: new Map() };
  const push = (map: Map<string, Entity[]>, key: string, entity: Entity) => {
    map.set(key, [...(map.get(key) ?? []), entity]);
  };
  for (const entity of entities) {
    if (entity.kind !== "crop" && entity.kind !== "forage") continue;
    const name = plain(entity.name.eng ?? "");
    if (name && !pools.named.has(name)) pools.named.set(name, entity);
    const family = extraOf(entity.extra, CROP_LABEL)?.eng;
    if (family) push(pools.families, plain(family), entity);
    const type = extraOf(entity.extra, TYPE_LABEL)?.eng;
    if (type) push(pools.typed, plain(type), entity);
  }
  return pools;
}

export function slotFits(
  slot: DishSlot,
  slots: readonly DishSlot[],
  fitting: readonly Entity[],
  pools: FitPools,
): SlotFit[] {
  return slot.options.map((option): SlotFit => {
    const key = plain(option);
    const classOf = (entity: Entity) =>
      ingredientClasses(entity).find((each) => plain(each.name.eng ?? "") === key);
    const classed = fitting.filter((entity) => classOf(entity) !== undefined);
    if (classed.length > 0) {
      const twice = slots.filter((other) => other.options.some((name) => plain(name) === key)).length > 1;
      const wanted = slot.grade ? RARITY_OF[slot.grade] : null;
      const fits = classed.filter((entity) => {
        if (wanted === null) return true;
        if (entity.kind === "critter") return !twice || entity.rarity.value === wanted;
        return "cookingGrade" in entity && entity.cookingGrade === wanted;
      });
      return {
        option,
        source: "class",
        fits: cheapestFirst(fits).slice(0, FITS_SHOWN),
        total: fits.length,
        classKey: classOf(classed[0])?.key,
        gradeUnknown: false,
        partial: WIDE_CLASSES.has(key),
      };
    }
    const named = pools.named.get(key);
    if (named) {
      return { option, source: "named", fits: [named], total: 1, gradeUnknown: slot.grade !== null, partial: false };
    }
    const typed = pools.typed.get(key);
    if (typed) {
      return {
        option,
        source: "typed",
        fits: cheapestFirst(typed).slice(0, FITS_SHOWN),
        total: typed.length,
        gradeUnknown: slot.grade !== null,
        partial: false,
      };
    }
    return { option, source: "unknown", fits: [], total: 0, gradeUnknown: false, partial: false };
  });
}

export function dishFactsOf(recipe: Recipe, cooking: DataTable | null | undefined): DishFacts {
  const row = cooking?.sections
    .find((section) => section.id === "dishes")
    ?.rows.find((each) => items(each.dish).some((dish) => dish.ref === recipe.id));
  const chef = typeof row?.chef === "number" ? row.chef : undefined;
  const sells = typeof row?.price === "number" ? row.price : undefined;
  const cookware = text(row?.cookware);
  const obtained = extraOf(recipe.extra, OBTAINED_LABEL);
  return {
    ...(cookware ? { cookware } : {}),
    ...(chef === undefined ? {} : { chef }),
    ...(sells === undefined ? {} : { price: sells }),
    secret: extraOf(recipe.extra, SECRET_LABEL) !== undefined,
    ...(obtained ? { obtained } : {}),
  };
}

export function topPriceBonus(cooking: DataTable | null | undefined): number | null {
  const rows = cooking?.sections.find((section) => section.id === "proficiency")?.rows ?? [];
  const bonuses = rows.map((row) => row.price).filter((value): value is number => typeof value === "number");
  const top = Math.max(0, ...bonuses);
  return top > 0 ? top : null;
}

export function secretGiver(bonds: DataTable | null | undefined, recipeId: string): string | null {
  const rows = bonds?.sections.find((section) => section.id === "bff-gifts")?.rows ?? [];
  const row = rows.find((each) => items(each.recipe).some((given) => given.ref === recipeId));
  return items(row?.neighbor)[0]?.ref ?? null;
}

export function relatedDishes(dish: Recipe, dishes: readonly Recipe[], locale: Locale): Recipe[] {
  const wanted = new Set(dishSlots(dish, locale).flatMap((slot) => slot.options.map(plain)));
  return dishes
    .filter((other) => other.id !== dish.id)
    .map((other) => ({
      other,
      shared: new Set(
        dishSlots(other, locale)
          .flatMap((slot) => slot.options.map(plain))
          .filter((name) => wanted.has(name)),
      ).size,
    }))
    .filter((scored) => scored.shared > 0)
    .sort((a, b) => b.shared - a.shared || a.other.catalogNo - b.other.catalogNo)
    .slice(0, RELATED_SHOWN)
    .map((scored) => scored.other);
}
