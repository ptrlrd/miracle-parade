"use client";

import { useId, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Minus, Plus, X } from "lucide-react";
import { changeFinder, useFinder } from "@/app/components/tools/recipe-finder-store";
import { IconTile, Segmented, Tag, TextInput } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { withoutGradeNote } from "@/lib/finder-grade";
import type { ArtSource } from "@/lib/placeholder-art";
import { matchNames, prepareNames } from "@/lib/profit";
import {
  MAX_HELD_QTY,
  RECIPE_MODES,
  addHeld,
  echoQuery,
  inMode,
  setHeldQty,
  toggleHeld,
  typedAmount,
  type FinderIngredient,
  type RecipeMode,
} from "@/lib/recipe-finder";

const SUGGESTIONS = 8;
const ROUND =
  "inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-ctl border border-line-strong bg-chip text-ink transition-colors duration-150 hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-55";

const UNPICTURED: ArtSource = { id: "ingredient", kind: "forage", category: "ingredient" };

export function ingredientArt(item: FinderIngredient): ArtSource {
  if (!item.kind) return item.art ?? UNPICTURED;
  return {
    id: item.key,
    kind: item.kind,
    ...(item.icon ? { icon: item.icon } : {}),
    ...(item.category ? { category: item.category } : {}),
  };
}

function IngredientName({ item }: { item: FinderIngredient }) {
  return (
    <>
      {item.grade && !item.kind ? withoutGradeNote(item.name) : item.name}
      <GradeTag item={item} />
    </>
  );
}

function GradeTag({ item }: { item: FinderIngredient }) {
  const t = useTranslations("recipeFinder");
  if (!item.grade) return null;
  return <Tag className="ms-1.5 align-middle">{t(item.grade === 3 ? "gradeStellar" : "gradeRare")}</Tag>;
}

export function clearHeld(ingredients: readonly FinderIngredient[], mode: RecipeMode) {
  const names = new Map(ingredients.map((item) => [item.key, item]));
  changeFinder((current) => ({
    held: Object.fromEntries(
      Object.entries(current.held).filter(([key]) => {
        const item = names.get(key);
        return !(item && inMode(item, mode));
      }),
    ),
  }));
}

function HeldStepper({
  value,
  name,
  onChange,
}: {
  value: number;
  name: string;
  onChange: (value: number) => void;
}) {
  const t = useTranslations("recipeFinder");
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        aria-label={t("less", { name })}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
        className={ROUND}
      >
        <Minus aria-hidden className="size-4" strokeWidth={3} />
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        enterKeyHint="done"
        aria-label={t("quantity", { name })}
        value={draft ?? String(value)}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const typed = typedAmount(event.target.value, MAX_HELD_QTY);
          setDraft(typed.text);
          if (typed.amount !== null) onChange(typed.amount);
        }}
        onBlur={() => setDraft(null)}
        className="h-11 w-14 min-w-0 rounded-ctl border border-line-strong bg-paper px-1 text-center text-base font-extrabold text-ink tabular-nums hover:border-line-strong"
      />
      <button
        type="button"
        aria-label={t("more", { name })}
        disabled={value >= MAX_HELD_QTY}
        onClick={() => onChange(value + 1)}
        className={ROUND}
      >
        <Plus aria-hidden className="size-4" strokeWidth={3} />
      </button>
    </span>
  );
}

export function RecipePicker({
  ingredients,
  onMode,
}: {
  ingredients: FinderIngredient[];
  onMode?: (mode: RecipeMode) => void;
}) {
  const t = useTranslations("recipeFinder");
  const tType = useTranslations("recipeType");
  const uid = useId();
  const { mode, held } = useFinder();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [closed, setClosed] = useState(false);
  const [announced, setAnnounced] = useState("");

  const index = useMemo(() => prepareNames(ingredients), [ingredients]);
  const suggestions = useMemo(
    () =>
      query.trim()
        ? matchNames(index, query, (item) => inMode(item, mode) && !(held[item.key] > 0)).slice(0, SUGGESTIONS)
        : [],
    [index, query, mode, held],
  );
  const mine = useMemo(
    () => ingredients.filter((item) => inMode(item, mode) && held[item.key] > 0),
    [ingredients, mode, held],
  );
  const listId = `${uid}-suggestions`;
  const optionId = (at: number) => `${uid}-option-${at}`;
  const open = !closed && query.trim() !== "";
  const current = Math.min(active, Math.max(0, suggestions.length - 1));

  const add = (item: FinderIngredient) => {
    changeFinder((state) => ({ held: addHeld(state.held, item.key) }));
    setAnnounced(t("added", { name: item.name }));
    setQuery("");
    setActive(0);
  };

  return (
    <div className="flex flex-col gap-3">
      <Segmented
        legend={t("mode")}
        value={mode}
        onChange={(key) => {
          changeFinder(() => ({ mode: key }));
          setQuery("");
          onMode?.(key);
        }}
        onRepeat={(key) => onMode?.(key)}
        options={RECIPE_MODES.map((key) => ({ value: key, label: tType(key) }))}
        className="sm:w-fit"
      />
      <div className="relative">
        <TextInput
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && suggestions.length > 0 ? optionId(current) : undefined}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            setClosed(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" && suggestions.length > 0) {
              event.preventDefault();
              setClosed(false);
              setActive((current + 1) % suggestions.length);
            } else if (event.key === "ArrowUp" && suggestions.length > 0) {
              event.preventDefault();
              setClosed(false);
              setActive((current + suggestions.length - 1) % suggestions.length);
            } else if (event.key === "Enter" && open && suggestions.length > 0) {
              event.preventDefault();
              add(suggestions[current]);
            } else if (event.key === "Escape") {
              if (open) event.preventDefault();
              if (open) setClosed(true);
              else setQuery("");
            }
          }}
          placeholder={t(mode === "crafting" ? "cook.addMaterial" : "cook.add")}
          aria-label={t(mode === "crafting" ? "cook.addMaterial" : "cook.add")}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="done"
        />
        <ul
          id={listId}
          role="listbox"
          aria-label={t("cook.suggestions")}
          hidden={!open || suggestions.length === 0}
          className="absolute inset-x-0 top-full z-drop mt-1 flex flex-col overflow-hidden rounded-ctl border-2 border-line-strong bg-paper shadow-[0_3px_0_var(--edge)]"
        >
          {suggestions.map((item, at) => {
            const art = ingredientArt(item);
            return (
              <li
                key={item.key}
                id={optionId(at)}
                role="option"
                aria-selected={at === current}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => add(item)}
                onMouseMove={() => setActive(at)}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-2 px-3 py-1 font-extrabold",
                  at === current && "bg-chip",
                )}
              >
                <IconTile entity={art} size="xs" />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <IngredientName item={item} />
                </span>
                {!item.kind && <span className="text-fine font-bold text-muted">{t("cook.group")}</span>}
              </li>
            );
          })}
        </ul>
        {open && suggestions.length === 0 && (
          <p className="mt-2 text-small text-muted [overflow-wrap:anywhere]">
            {t("noIngredient", { query: echoQuery(query) })}
          </p>
        )}
      </div>
      <p role="status" className="sr-only">
        {announced}
      </p>
      {mine.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {mine.map((item) => (
            <li
              key={item.key}
              className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-ctl border border-line-strong bg-paper px-2.5 py-1.5"
            >
              <IconTile entity={ingredientArt(item)} size="sm" label={item.name} />
              <span className="min-w-28 flex-1 leading-tight font-extrabold [overflow-wrap:anywhere]">
                <IngredientName item={item} />
              </span>
              <span className="ms-auto inline-flex items-center gap-1">
                <HeldStepper
                  value={held[item.key]}
                  name={item.name}
                  onChange={(qty) =>
                    changeFinder((state) => ({ held: setHeldQty(state.held, item.key, qty) }))
                  }
                />
                <button
                  type="button"
                  onClick={() => changeFinder((state) => ({ held: toggleHeld(state.held, item.key) }))}
                  aria-label={t("remove", { name: item.name })}
                  className={ROUND}
                >
                  <X aria-hidden className="size-4" strokeWidth={3} />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
