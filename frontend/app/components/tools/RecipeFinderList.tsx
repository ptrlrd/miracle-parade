import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import type {
  FinderIngredient,
  FinderRecipe,
  RecipeMode,
  RecipeNeed,
  UnrecordedDish,
} from "@/lib/recipe-finder";

interface Entry {
  key: string;
  name: string;
  href: string;
  chef?: number;
  needs?: RecipeNeed[];
}

export async function RecipeFinderList({
  recipes,
  ingredients,
  unrecorded,
}: {
  recipes: FinderRecipe[];
  ingredients: FinderIngredient[];
  unrecorded: UnrecordedDish[];
}) {
  const [locale, t] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations("recipeFinder"),
  ]);
  const collator = new Intl.Collator(HTML_LANG[locale], { sensitivity: "base" });
  const names = new Map(ingredients.map((item) => [item.key, item.name]));

  const needText = (need: RecipeNeed) => {
    const name = need.options.map((key) => names.get(key) ?? key).join(t("either"));
    return need.qty > 1 ? `${name} ${t("times", { count: need.qty })}` : name;
  };

  const entries = (mode: RecipeMode): Entry[] => {
    const listed: Entry[] = recipes
      .filter((recipe) => recipe.mode === mode)
      .map((recipe) => ({
        key: recipe.key,
        name: recipe.name,
        href: recipe.href,
        needs: recipe.needs,
        ...(recipe.chef === undefined ? {} : { chef: recipe.chef }),
      }));
    return (mode === "cooking" ? [...listed, ...unrecorded] : listed).sort((a, b) =>
      collator.compare(a.name, b.name),
    );
  };

  const list = (mode: RecipeMode, title: string) => {
    const rows = entries(mode);
    if (rows.length === 0) return null;
    return (
      <details className="panel">
        <summary className="flex min-h-11 cursor-pointer items-center font-extrabold">{title}</summary>
        <ul className="mt-3 gap-x-8 text-small lg:columns-2 [&>li]:break-inside-avoid [&>li]:py-1.5 [&_a]:link [&_a]:font-extrabold [&_span]:block [&_span]:text-fine [&_span]:text-muted">
          {rows.map((entry) => {
            const detail = [
              entry.chef === undefined ? null : t("chefFrom", { level: entry.chef }),
              entry.needs ? entry.needs.map(needText).join(", ") : t("index.unrecorded"),
            ].filter(Boolean);
            return (
              <li key={entry.key}>
                <Link href={entry.href}>{entry.name}</Link>
                <span>{detail.join(" · ")}</span>
              </li>
            );
          })}
        </ul>
      </details>
    );
  };

  return (
    <section aria-label={t("index.label")} className="flex flex-col gap-3">
      {list("cooking", t("index.cooking"))}
    </section>
  );
}
