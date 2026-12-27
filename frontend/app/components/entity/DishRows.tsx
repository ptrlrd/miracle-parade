import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { groupShares } from "@/lib/cutoff";
import type { DishFacts, DishTypeGroup } from "@/lib/dish-index";
import type { Entity } from "@/types/game-data";
import { CutoffGroups } from "./CutoffGroups";
import { FACT_GRID, FACT_ITEM, FactRowLink, FactRows, ROW_CUTOFF } from "./FactRows";
import { SubHeading } from "./sections";

type Pages = ReadonlyMap<string, Entity>;

function useSource(): (dish: DishFacts) => string | null {
  const t = useTranslations();
  return (dish) =>
    dish.chef !== null
      ? t("recipeFinder.chefLevel", { level: dish.chef })
      : dish.secret
        ? t("dish.secretRecipe")
        : null;
}

const joined = (facts: readonly (string | null | undefined)[]) => facts.filter(Boolean).join(" · ");

export function DishesByType({ groups, pages }: { groups: readonly DishTypeGroup[]; pages: Pages }) {
  const t = useTranslations("cookList");
  const source = useSource();
  const listed = groups
    .map((group) => ({ ...group, dishes: group.dishes.filter((dish) => pages.has(dish.id)) }))
    .filter((group) => group.dishes.length > 0);
  const sizes = listed.map((group) => group.dishes.length);
  const shares = groupShares(sizes, ROW_CUTOFF);
  return (
    <CutoffGroups
      showAll={t("showAll", { count: sizes.reduce((sum, size) => sum + size, 0) })}
      className={FACT_GRID}
      itemClassName={FACT_ITEM}
      groups={listed.map((group, at) => ({
        key: group.key,
        heading: <SubHeading count={group.dishes.length}>{group.name}</SubHeading>,
        shown: shares[at],
        items: group.dishes.map((dish) => ({
          key: dish.id,
          node: <FactRowLink entity={pages.get(dish.id)!} facts={joined([source(dish), dish.effect?.name])} />,
        })),
      }))}
    />
  );
}

export function DishFactRows({ dishes, pages }: { dishes: readonly DishFacts[]; pages: Pages }) {
  const source = useSource();
  return (
    <FactRows
      rows={dishes.flatMap((dish) => {
        const entity = pages.get(dish.id);
        return entity ? [{ entity, facts: joined([source(dish), dish.effect?.name]) }] : [];
      })}
    />
  );
}

export function SameEffectRows({ dishes, pages }: { dishes: readonly DishFacts[]; pages: Pages }) {
  const format = useSiteFormatter();
  const source = useSource();
  const percent = (chance: number) => format.number(chance / 100, { style: "percent", maximumFractionDigits: 2 });
  return (
    <FactRows
      rows={dishes.flatMap((dish) => {
        const entity = pages.get(dish.id);
        const { effect } = dish;
        return entity && effect
          ? [
              {
                entity,
                facts: joined([
                  effect.name,
                  effect.chance === null ? null : percent(effect.chance),
                  effect.length,
                  source(dish),
                ]),
              },
            ]
          : [];
      })}
    />
  );
}
