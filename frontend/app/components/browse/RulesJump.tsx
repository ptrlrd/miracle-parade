import { getTranslations } from "next-intl/server";

export type RulesJumpKey =
  | "dyeing"
  | "groundDecals"
  | "archiboos"
  | "chefLevels"
  | "proficiency"
  | "cookware"
  | "miracleFeasts"
  | "mealEffects";

const TARGET: Record<RulesJumpKey, string> = {
  dyeing: "#dyeing",
  groundDecals: "#ground-decals",
  archiboos: "#archiboos",
  chefLevels: "#chef-levels",
  proficiency: "#proficiency",
  cookware: "#cookware",
  miracleFeasts: "#miracle-feasts",
  mealEffects: "#meal-effects",
};

export async function RulesJump({ keys }: { keys: readonly RulesJumpKey[] }) {
  const t = await getTranslations("rulesJump");
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-small">
      {keys.map((key) => (
        <li key={key}>
          <a href={TARGET[key]} className="link tap">
            {t(key)}
          </a>
        </li>
      ))}
    </ul>
  );
}
