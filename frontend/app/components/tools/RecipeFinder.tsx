"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Check, X } from "lucide-react";
import { QuantityStepper, roundButtonClasses } from "@/app/components/tools/calculator-parts";
import { changeFinder, useFinder } from "@/app/components/tools/recipe-finder-store";
import {
  IconTile,
  LeafHeading,
  Segmented,
  Select,
  Tag,
  TextInput,
  buttonClasses,
  chipClasses,
} from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { matchNames, prepareNames } from "@/lib/profit";
import {
  MAX_HELD_QTY,
  RECIPE_MODES,
  RECIPE_SORTS,
  chefLevels,
  findRecipes,
  inMode,
  sectionIngredients,
  setHeldQty,
  toggleHeld,
  type FinderIngredient,
  type IngredientSection,
  type MissingNeed,
  type RecipeFinderData,
  type RecipeMatch,
  type RecipeNeed,
  type RecipeSort,
} from "@/lib/recipe-finder";

const ECHO_LIMIT = 40;

function echoQuery(query: string): string {
  const text = query.trim();
  return text.length > ECHO_LIMIT ? `${text.slice(0, ECHO_LIMIT)}\u2026` : text;
}

const SECTION_PAGE = 12;
const GROUP_PAGE = 12;
const RESULT_PAGE = 12;
const PICK_ANCHOR = "pick-ingredients";
const RESULTS_ANCHOR = "recipe-results";

function pictured(item: FinderIngredient | undefined) {
  return item?.kind && item.icon ? ingredientArt(item) : undefined;
}

function ingredientArt(item: FinderIngredient) {
  return item.kind
    ? {
        id: item.key,
        kind: item.kind,
        ...(item.icon ? { icon: item.icon } : {}),
        ...(item.category ? { category: item.category } : {}),
      }
    : undefined;
}

export function RecipeFinder({
  recipes,
  ingredients,
  currency,
}: RecipeFinderData & { currency: string | null }) {
  const t = useTranslations("recipeFinder");
  const tType = useTranslations("recipeType");
  const format = useSiteFormatter();
  const uid = useId();
  const state = useFinder();
  const { mode, held, counting, chef } = state;
  const sort: RecipeSort = mode === "crafting" && state.sort === "strength" ? "match" : state.sort;

  const [query, setQuery] = useState("");
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const [groupChips, setGroupChips] = useState(GROUP_PAGE);
  const [shownReady, setShownReady] = useState(RESULT_PAGE);
  const [shownAlmost, setShownAlmost] = useState(RESULT_PAGE);

  const names = useMemo(() => new Map(ingredients.map((item) => [item.key, item])), [ingredients]);
  const index = useMemo(() => prepareNames(ingredients), [ingredients]);
  const offered = useMemo(
    () => matchNames(index, query, (item) => inMode(item, mode)),
    [index, query, mode],
  );
  const groups = useMemo(() => offered.filter((item) => !item.kind), [offered]);
  const sections = useMemo(
    () => sectionIngredients(offered.filter((item) => item.kind)),
    [offered],
  );
  const mine = useMemo(
    () => ingredients.filter((item) => inMode(item, mode) && held[item.key] > 0),
    [ingredients, mode, held],
  );
  const levels = useMemo(() => chefLevels(recipes), [recipes]);
  const results = useMemo(
    () => findRecipes(recipes, { mode, held, counting, chef, sort, groups: names }),
    [recipes, mode, held, counting, chef, sort, names],
  );

  if (recipes.length === 0) {
    return <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("unavailable")}</p>;
  }

  const coin = currency ?? t("dough");
  const sectionLabel = (section: IngredientSection) =>
    mode === "crafting" && (section === "fruitFlowers" || section === "other")
      ? (`craftingSections.${section}` as const)
      : (`sections.${section}` as const);
  const resetPages = () => {
    setShownReady(RESULT_PAGE);
    setShownAlmost(RESULT_PAGE);
  };
  const needName = (need: RecipeNeed) =>
    need.options.map((key) => names.get(key)?.name ?? key).join(t("either"));
  const needLabel = (need: RecipeNeed) => (
    <span className="inline-flex flex-wrap items-center gap-x-1 gap-y-0.5">
      {need.options.map((key, at) => {
        const item = names.get(key);
        const art = pictured(item);
        return (
          <span key={key} className="inline-flex min-h-7 items-center gap-1">
            {at > 0 && <span>{t("either")}</span>}
            {art && <IconTile entity={art} size="xs" />}
            <span>{item?.name ?? key}</span>
          </span>
        );
      })}
      {need.qty > 1 && <span className="tabular-nums">{t("times", { count: need.qty })}</span>}
    </span>
  );
  const missingLabel = ({ need, short }: MissingNeed) =>
    counting && short > 1
      ? t("missingQty", { name: needName(need), count: short })
      : t("missing", { name: needName(need) });

  const resultRow = ({ recipe, missing }: RecipeMatch) => {
    const facts = [
      recipe.chef !== undefined && t("chefFrom", { level: recipe.chef }),
      recipe.strength !== undefined && t("strength", { amount: format.number(recipe.strength) }),
      recipe.price !== undefined &&
        t("sells", { amount: format.number(recipe.price), currency: coin }),
      recipe.priceRange !== undefined &&
        (recipe.priceRange.high === undefined
          ? t("sellsFrom", { low: format.number(recipe.priceRange.low), currency: coin })
          : t("sellsAbout", {
              low: format.number(recipe.priceRange.low),
              high: format.number(recipe.priceRange.high),
              currency: coin,
            })),
    ].filter((fact): fact is string => typeof fact === "string");
    return (
      <li
        key={recipe.key}
        className="flex items-start gap-2.5 rounded-ctl border-2 border-line bg-paper px-2.5 py-1.5"
      >
        <IconTile
          entity={{ id: recipe.key, kind: recipe.kind, ...(recipe.icon ? { icon: recipe.icon } : {}) }}
          size="sm"
          className="mt-1"
        />
        <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 pb-1">
          <Link href={recipe.href} className="link flex min-h-11 items-center leading-tight font-extrabold">
            {recipe.name}
          </Link>
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-fine text-muted">
            {recipe.needs.map((need) => (
              <li key={need.options.join("|")}>{needLabel(need)}</li>
            ))}
          </ul>
          {facts.length > 0 && (
            <span className="text-fine font-bold tabular-nums">{facts.join(" · ")}</span>
          )}
          {missing.map((each) => (
            <Tag
              key={each.need.options.join("|")}
              wrap
              className="mt-0.5 bg-tag-warning text-tag-warning-ink"
            >
              {missingLabel(each)}
            </Tag>
          ))}
        </span>
      </li>
    );
  };

  const ingredientChip = (item: FinderIngredient) => {
    const pressed = held[item.key] > 0;
    const art = pictured(item);
    return (
      <button
        key={item.key}
        type="button"
        aria-pressed={pressed}
        onClick={() => {
          changeFinder((current) => ({ held: toggleHeld(current.held, item.key) }));
          resetPages();
        }}
        className={chipClasses({ pressed, touch: true })}
      >
        {pressed && <Check aria-hidden className="size-4" strokeWidth={3} />}
        {art && <IconTile entity={art} size="xs" className="-ms-1.5" />}
        {item.name}
      </button>
    );
  };

  const resultList = (
    id: string,
    title: string,
    matches: RecipeMatch[],
    shown: number,
    more: () => void,
    empty: ReactNode,
  ) => (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <LeafHeading id={id} title={title} tone="recipes" className="mb-0" />
      {matches.length === 0 ? (
        <p className="rounded-ctl border-2 border-dashed border-rule-strong px-3 py-3 text-small text-muted">
          {empty}
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">{matches.slice(0, shown).map(resultRow)}</ul>
      )}
      {matches.length > shown && (
        <button
          type="button"
          onClick={more}
          className={cn(chipClasses({ touch: true }), "self-start")}
        >
          {t("showMore", { count: matches.length - shown })}
        </button>
      )}
    </section>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start lg:gap-6">
      <div className="flex min-w-0 flex-col gap-4">
        <Segmented
          legend={t("mode")}
          value={mode}
          onChange={(key) => {
            changeFinder(() => ({ mode: key }));
            setQuery("");
            setOpened({});
            setGroupChips(GROUP_PAGE);
            resetPages();
          }}
          options={RECIPE_MODES.map((key) => ({ value: key, label: tType(key) }))}
          className="sm:w-fit"
        />

        <section
          id={PICK_ANCHOR}
          aria-labelledby={`${uid}-pick`}
          className="panel flex scroll-mt-20 flex-col gap-3"
        >
          <div>
            <LeafHeading id={`${uid}-pick`} title={t(`pick.${mode}`)} tone="recipes" className="mb-1" />
            <p className="text-small text-muted">{t(`pickNote.${mode}`)}</p>
            {mode === "cooking" && <p className="mt-1 text-small text-muted">{t("gradeNote")}</p>}
          </div>
          <TextInput
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpened({});
              setGroupChips(GROUP_PAGE);
            }}
            placeholder={t(`search.${mode}`)}
            aria-label={t(`search.${mode}`)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="search"
          />
          {offered.length === 0 ? (
            <div className="flex flex-col items-start gap-2 rounded-ctl bg-note px-3.5 py-2.5">
              <p className="max-w-full font-bold [overflow-wrap:anywhere]">
                {t("noIngredient", { query: echoQuery(query) })}
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setOpened({});
                  setGroupChips(GROUP_PAGE);
                }}
                className={buttonClasses({ variant: "secondary", size: "touch" })}
              >
                {t("clearSearch")}
              </button>
            </div>
          ) : (
            <>
              {sections.map(({ section, items }) => {
                const heading = `${uid}-section-${section}`;
                const open = opened[section] === true;
                const shown = open ? items : items.slice(0, SECTION_PAGE);
                return (
                  <div key={section} className="flex flex-col gap-1.5">
                    <h3 id={heading} className="font-display text-small font-extrabold">
                      {t(sectionLabel(section))}
                    </h3>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby={heading}>
                      {shown.map(ingredientChip)}
                    </div>
                    {items.length > shown.length && (
                      <button
                        type="button"
                        onClick={() => setOpened((current) => ({ ...current, [section]: true }))}
                        className={cn(chipClasses({ touch: true }), "self-start")}
                      >
                        {t("showMore", { count: items.length - shown.length })}
                      </button>
                    )}
                  </div>
                );
              })}
              {groups.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <h3 id={`${uid}-groups`} className="font-display text-small font-extrabold">
                    {t("groups")}
                  </h3>
                  <p className="text-fine text-muted">{t("groupsNote")}</p>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby={`${uid}-groups`}>
                    {groups.slice(0, groupChips).map(ingredientChip)}
                  </div>
                  {groups.length > groupChips && (
                    <button
                      type="button"
                      onClick={() => setGroupChips(groups.length)}
                      className={cn(chipClasses({ touch: true }), "self-start")}
                    >
                      {t("showMore", { count: groups.length - groupChips })}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
          <div className="flex flex-wrap items-center gap-2 border-t-2 border-dashed border-line pt-3">
            <p role="status" className="min-w-0 flex-1 font-extrabold">
              {t("picked", { count: mine.length })}
            </p>
            <button
              type="button"
              aria-pressed={counting}
              onClick={() => changeFinder((current) => ({ counting: !current.counting }))}
              className={chipClasses({ pressed: counting, touch: true })}
            >
              {t("counting")}
            </button>
            {mine.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  changeFinder((current) => ({
                    held: Object.fromEntries(
                      Object.entries(current.held).filter(
                        ([key]) => {
                          const item = names.get(key);
                          return !(item && inMode(item, mode));
                        },
                      ),
                    ),
                  }))
                }
                className={buttonClasses({ variant: "secondary", size: "touch" })}
              >
                {t("clear")}
              </button>
            )}
          </div>
          {counting && mine.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {mine.map((item) => (
                <li
                  key={item.key}
                  className="flex flex-wrap items-center gap-2 rounded-ctl border-2 border-line bg-paper px-2.5 py-1.5"
                >
                  <IconTile entity={ingredientArt(item)} size="sm" label={item.name} />
                  <span className="min-w-24 flex-1 leading-tight font-extrabold">{item.name}</span>
                  <QuantityStepper
                    value={held[item.key]}
                    max={MAX_HELD_QTY}
                    onChange={(qty) =>
                      changeFinder((current) => ({ held: setHeldQty(current.held, item.key, qty) }))
                    }
                    labels={{
                      less: t("less", { name: item.name }),
                      more: t("more", { name: item.name }),
                      amount: t("quantity", { name: item.name }),
                    }}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      changeFinder((current) => ({ held: toggleHeld(current.held, item.key) }))
                    }
                    aria-label={t("remove", { name: item.name })}
                    className={roundButtonClasses()}
                  >
                    <X aria-hidden className="size-4" strokeWidth={3} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-fine text-muted">{t(counting ? "countingNote" : "private")}</p>
        </section>
      </div>

      {mine.length > 0 && (
        <p className="sticky bottom-[calc(var(--spacing-tabbar)+env(safe-area-inset-bottom)+1.75rem)] z-20 mr-16 flex min-h-14 items-center gap-2 rounded-full border-2 border-line-strong bg-paper py-1.5 pr-1.5 pl-4 shadow-[0_3px_0_var(--edge)] lg:hidden">
          <span className="min-w-0 flex-1 text-fine leading-tight font-extrabold tabular-nums">
            {t("barSummary", {
              ready: format.number(results.ready.length),
              almost: format.number(results.almost.length),
            })}
          </span>
          <a
            href={`#${RESULTS_ANCHOR}`}
            className={cn(buttonClasses({ size: "touch" }), "flex-none")}
          >
            {t(`seeResults.${mode}`)}
          </a>
        </p>
      )}

      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap gap-3">
          {mode === "cooking" && levels.length > 0 && (
            <label className="flex min-w-40 flex-1 flex-col gap-1">
              <span className="font-extrabold">{t("chef")}</span>
              <Select
                value={chef ?? ""}
                onChange={(event) => {
                  changeFinder(() => ({ chef: Number(event.target.value) || null }));
                  resetPages();
                }}
              >
                <option value="">{t("anyChef")}</option>
                {levels.map((level) => (
                  <option key={level} value={level}>
                    {t("chefLevel", { level })}
                  </option>
                ))}
              </Select>
            </label>
          )}
          <label className="flex min-w-40 flex-1 flex-col gap-1">
            <span className="font-extrabold">{t("sort")}</span>
            <Select
              value={sort}
              onChange={(event) => {
                const picked = RECIPE_SORTS.find((key) => key === event.target.value);
                if (picked) changeFinder(() => ({ sort: picked }));
              }}
            >
              {RECIPE_SORTS.filter((key) => mode === "cooking" || key !== "strength").map((key) => (
                <option key={key} value={key}>
                  {t(`sorts.${key}`)}
                </option>
              ))}
            </Select>
          </label>
        </div>
        {mode === "cooking" && chef !== null && (
          <p className="text-fine text-muted">{t("chefNote")}</p>
        )}

        {mine.length === 0 ? (
          <p className="rounded-ctl border-2 border-dashed border-rule-strong px-3 py-3 text-small text-muted">
            {t(`empty.${mode}`)}{" "}
            <a href={`#${PICK_ANCHOR}`} className="link lg:hidden">
              {t("jumpToPick")}
            </a>
          </p>
        ) : (
          <div id={RESULTS_ANCHOR} aria-live="polite" className="flex scroll-mt-20 flex-col gap-4">
            {resultList(
              `${uid}-ready`,
              t(`ready.${mode}`, { count: results.ready.length }),
              results.ready,
              shownReady,
              () => setShownReady((count) => count + RESULT_PAGE * 2),
              <>
                <span className="block">{t("noReady")}</span>
                <span className="block">{t(`noReadyHint.${mode}`)}</span>
              </>,
            )}
            {resultList(
              `${uid}-almost`,
              t(`almost.${mode}`, { count: results.almost.length }),
              results.almost,
              shownAlmost,
              () => setShownAlmost((count) => count + RESULT_PAGE * 2),
              t("noAlmost"),
            )}
          </div>
        )}
      </div>
    </div>
  );
}
