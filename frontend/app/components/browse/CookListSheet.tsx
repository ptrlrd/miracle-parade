"use client";

import { useEffect, useMemo, useReducer, useRef, useState, type Dispatch } from "react";
import { flushSync } from "react-dom";
import { useTranslations } from "next-intl";
import { Minus, Plus, X } from "lucide-react";
import Modal from "@/app/components/shell/Modal";
import { ingredientArt } from "@/app/components/tools/RecipePicker";
import { useFinder } from "@/app/components/tools/recipe-finder-store";
import { Button, IconTile, Tag, copyText } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import {
  LINE_KINDS,
  MAX_SERVINGS,
  asText,
  buildCookList,
  countedRecipes,
  unknownNames,
  type CookLine,
  type CookList,
  type CookNeed,
  type CookRecipeRow,
  type CookSectionLines,
  type LineKind,
} from "@/lib/cook-list";
import { cn } from "@/lib/cn";
import type { FinderGrade } from "@/lib/finder-grade";
import { typedAmount, type FinderIngredient, type RecipeFinderData } from "@/lib/recipe-finder";
import { NO_LABEL, escapeClosesLabel, needLabelReducer, type NeedLabelEvent } from "./need-label";
import { RecipeNeeds } from "./RecipeNeeds";
import { clearAll, removePick, setServings, undoLast, useCookList } from "./cook-list-store";
import { CookListUndo } from "./CookListUndo";

const RECIPES_FIRST = 12;
const COPIED_MS = 3000;
const ROUND =
  "inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-ctl border border-line-strong bg-chip text-ink transition-colors duration-150 hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-55";

export interface CookListSheetProps {
  onClose: () => void;
  data: RecipeFinderData | null;
  siteKeys: ReadonlySet<string> | null;
  failed: boolean;
  onRetry: () => void;
}

function useLabels() {
  const t = useTranslations("cookList");
  const rf = useTranslations("recipeFinder");
  const gradeWord = (grade: FinderGrade) => rf(grade === 3 ? "gradeStellar" : "gradeRare");
  const joined = (line: CookNeed): string => line.names.join(rf("either"));
  const name = (line: CookNeed): string => (line.kind === "any" ? t("any", { name: line.names[0] }) : joined(line));
  const graded = (line: CookNeed, base: string): string =>
    line.grade ? t("copyGrade", { name: base, grade: gradeWord(line.grade) }) : base;
  const plain = (line: CookNeed): string => graded(line, name(line));
  const bare = (line: CookNeed): string => graded(line, joined(line));
  return { t, gradeWord, name, plain, bare };
}

function Stepper({ name, value, onChange }: { name: string; value: number; onChange: (value: number) => void }) {
  const t = useTranslations("cookList");
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        aria-label={t("servingsLess", { name })}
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
        aria-label={t("servingsInput", { name })}
        value={draft ?? String(value)}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const typed = typedAmount(event.target.value, MAX_SERVINGS);
          setDraft(typed.text);
          if (typed.amount !== null) onChange(typed.amount);
        }}
        onBlur={() => setDraft(null)}
        className="h-11 w-12 min-w-0 rounded-ctl border border-line-strong bg-paper px-1 text-center text-base font-extrabold text-ink tabular-nums hover:border-line-strong"
      />
      <button
        type="button"
        aria-label={t("servingsMore", { name })}
        disabled={value >= MAX_SERVINGS}
        onClick={() => onChange(value + 1)}
        className={ROUND}
      >
        <Plus aria-hidden className="size-4" strokeWidth={3} />
      </button>
    </span>
  );
}

function LineRow({
  line,
  ingredients,
  note,
}: {
  line: CookLine;
  ingredients: ReadonlyMap<string, FinderIngredient>;
  note?: string;
}) {
  const { t, gradeWord, name } = useLabels();
  const known = ingredients.get(line.options[0]);
  const art = known ? ingredientArt(known) : undefined;
  const covered = line.left === 0;
  return (
    <>
      <li className="flex items-start gap-2.5 border-b border-line-strong py-2 last:border-b-0">
        {art && <IconTile entity={art} size="sm" label={name(line)} />}
        <div className="min-w-0 flex-1">
          <p className="font-extrabold [overflow-wrap:anywhere]">
            {name(line)}
            {line.grade && (
              <>
                {" "}
                <Tag className="align-middle">{gradeWord(line.grade)}</Tag>
              </>
            )}
            {covered && <span className="ms-2 text-fine font-bold text-muted">{t("coveredWord")}</span>}
          </p>
          {line.kind === "wide" && (
            <p className="text-fine text-muted">
              {line.grade ? t("wideNoteGraded", { grade: gradeWord(line.grade) }) : t("wideNote")}
            </p>
          )}
          {line.have > 0 && line.left > 0 && (
            <p className="text-fine text-muted">{t("youHave", { count: line.have })}</p>
          )}
          {note && <p className="text-fine text-muted">{note}</p>}
        </div>
        <span className="font-extrabold tabular-nums">
          ×{covered ? line.need : line.left}
        </span>
      </li>
    </>
  );
}

function RecipeRow({
  row,
  ingredients,
  openLabel,
  onLabel,
  onClose,
}: {
  row: CookRecipeRow;
  ingredients: ReadonlyMap<string, FinderIngredient>;
  openLabel: string | null;
  onLabel: Dispatch<NeedLabelEvent>;
  onClose: () => void;
}) {
  const { t, plain } = useLabels();
  const needs = (row.needs ?? []).map((need, at) => {
    const known = ingredients.get(need.options[0]);
    return {
      id: `${row.key}:${at}`,
      name: plain(need),
      count: need.need,
      art: known ? ingredientArt(known) : undefined,
      grade: need.grade,
    };
  });
  const hasNeeds = needs.length > 0;
  return (
    <li
      className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 border-b border-line-strong py-2 last:border-b-0 sm:gap-x-4"
      data-recipe={row.key}
    >
      <div className={cn("self-center leading-tight hyphens-auto", hasNeeds && "sm:self-end")}>
        {row.state === "gone" ? (
          <p className="font-bold [overflow-wrap:anywhere]">{t("gone", { name: row.name })}</p>
        ) : row.href ? (
          <Link href={row.href} onClick={onClose} className="link py-0 font-extrabold [overflow-wrap:anywhere]">
            {row.name}
          </Link>
        ) : (
          <p className="font-extrabold [overflow-wrap:anywhere]">{row.name}</p>
        )}
        {row.state === "unknown" && <p className="text-fine text-muted">{t("unknownIngredients")}</p>}
        {row.state === "unknownMaterials" && <p className="text-fine text-muted">{t("unknownMaterials")}</p>}
      </div>
      {hasNeeds && <RecipeNeeds recipe={row.name} needs={needs} openLabel={openLabel} onLabel={onLabel} />}
      <div className={cn("col-start-2 row-start-1 flex items-center gap-2 self-center", hasNeeds && "sm:row-end-3")}>
        {row.state !== "gone" && (
          <Stepper name={row.name} value={row.servings} onChange={(next) => setServings(row.key, next)} />
        )}
        <button
          type="button"
          data-remove
          aria-label={t("remove", { name: row.name })}
          onClick={() => removePick(row.key)}
          className={ROUND}
        >
          <X aria-hidden className="size-4" strokeWidth={3} />
        </button>
      </div>
    </li>
  );
}

function Lines({
  section,
  list,
  ingredients,
  headings,
}: {
  section: CookSectionLines;
  list: CookList;
  ingredients: ReadonlyMap<string, FinderIngredient>;
  headings: boolean;
}) {
  const { t, bare } = useLabels();
  const notes = list.overlaps.notes;
  const noteFor = (line: CookLine) => {
    const found = notes.get(line.id);
    const toward = found ? list.lineById.get(found.toward) : undefined;
    return toward ? t("alsoCounts", { line: bare(toward) }) : undefined;
  };
  const kindHeading: Record<LineKind, string> = {
    exact: t("kindExact"),
    any: t("kindAny"),
    either: t("kindEither"),
    wide: t("kindWide"),
  };
  const sectionName = section.section === "materials" ? t("sectionMaterials") : t("sectionIngredients");
  return (
    <>
      {headings && <h4 className="mt-3 text-small font-extrabold text-section-text">{sectionName}</h4>}
      {LINE_KINDS.filter((kind) => section.toGet[kind].length > 0).map((kind) => (
        <div key={kind} className="mt-2">
          <h5 className="text-fine font-extrabold text-muted">{kindHeading[kind]}</h5>
          <ul>
            {section.toGet[kind].map((line) => (
              <LineRow
                key={line.id}
                line={line}
                ingredients={ingredients}
                note={noteFor(line)}
              />
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

export function CookListSheet({ onClose, data, siteKeys, failed, onRetry }: CookListSheetProps) {
  const { t, plain } = useLabels();
  const snapshot = useCookList();
  const finder = useFinder();
  const [showAll, setShowAll] = useState(false);
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState<string | null>(null);
  const [label, onLabel] = useReducer(needLabelReducer, NO_LABEL);
  const recipeList = useRef<HTMLUListElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const picks = snapshot.picks;
  const ingredients = useMemo(
    () => new Map((data?.ingredients ?? []).map((item) => [item.key, item])),
    [data],
  );
  const list = useMemo(
    () =>
      data && siteKeys
        ? buildCookList({ picks, finder: data, held: finder.held, siteKeys })
        : null,
    [data, siteKeys, picks, finder.held],
  );
  const count = Object.keys(picks).length;
  const sectionKinds = new Set((list?.sections ?? []).map((each) => each.section));
  const title = t(
    count === 0 || sectionKinds.size > 1
      ? "titleMixed"
      : sectionKinds.has("materials")
        ? "titleCrafting"
        : "titleCooking",
  );
  const rows: CookRecipeRow[] = list?.rows ?? Object.entries(picks).map(([key, pick]) => ({
    key,
    name: pick.name,
    servings: pick.servings,
    state: "ready" as const,
  }));
  const shownRows = showAll ? rows : rows.slice(0, RECIPES_FIRST);
  const covered = list?.sections.flatMap((each) => each.covered) ?? [];
  const hasToGet = (list?.sections ?? []).some((each) => LINE_KINDS.some((kind) => each.toGet[kind].length > 0));

  useEffect(() => {
    const press = (event: PointerEvent) => {
      const button = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-need]") : null;
      onLabel({ type: "press", id: button?.dataset.need ?? null, pointer: event.pointerType });
    };
    document.addEventListener("pointerdown", press, true);
    return () => document.removeEventListener("pointerdown", press, true);
  }, []);

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (escapeClosesLabel(event, label)) onLabel({ type: "escape" });
    };
    document.addEventListener("keydown", escape, true);
    return () => document.removeEventListener("keydown", escape, true);
  }, [label]);

  const copy = async () => {
    if (!list) return;
    const text = asText(list, {
      title: t("copyTitle", { title, count: list.picked }),
      stillToGet: t("stillToGet"),
      covered: t("covered"),
      recipes: t("copyRecipes"),
      notCounted: (names, count) => t("notCounted", { names, count }),
      lineName: plain,
    });
    if (await copyText(text)) {
      setManual(null);
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), COPIED_MS);
    } else {
      setManual(text);
    }
  };

  const change = () => {
    onClose();
    setTimeout(() => {
      window.location.hash = "cook";
    }, 0);
  };

  const undoRemoval = () => {
    const restored = Object.keys(snapshot.undo?.before ?? {}).find((key) => !(key in picks));
    flushSync(undoLast);
    const row = recipeList.current?.querySelector(`[data-recipe="${restored}"]`);
    const control = row?.querySelector<HTMLElement>("[data-remove]") ?? closeButton.current;
    control?.focus();
  };

  const revealAll = () => {
    flushSync(() => setShowAll(true));
    recipeList.current?.children[RECIPES_FIRST]?.querySelector<HTMLElement>("a, button")?.focus();
  };

  const clear = () => {
    clearAll();
    onClose();
  };

  return (
    <Modal onClose={onClose} label={title} className="items-end justify-center sm:items-center sm:p-4">
      <div className="on-sheet flex max-h-[90dvh] w-full max-w-[35rem] flex-col rounded-t-[1.5rem] border-[3px] border-sheet-border bg-sheet text-ink shadow-pop sm:max-h-[80dvh] sm:rounded-[1.5rem]">
        <div className="flex items-center justify-between gap-3 border-b-2 border-panel py-2 pr-2 pl-4">
          <h2 className="text-subhead">{title}</h2>
          <button ref={closeButton} type="button" aria-label={t("close")} onClick={onClose} className={ROUND}>
            <X aria-hidden className="size-5" strokeWidth={2.6} />
          </button>
        </div>
        <div
          data-need-scroll
          onScroll={() => onLabel({ type: "scroll" })}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3"
        >
          {snapshot.undo?.kind === "remove" && (
            <p className="mb-2 rounded-ctl bg-note px-3 py-1 text-small font-bold">
              <CookListUndo undo={snapshot.undo} focusKind="remove" onUndo={undoRemoval} />
            </p>
          )}
          {count === 0 ? null : failed && !data ? (
            <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="min-w-0 flex-1 basis-56 font-bold">{t("failed")}</p>
              <Button variant="secondary" size="touch" onClick={onRetry}>
                {t("retry")}
              </Button>
            </div>
          ) : !list ? (
            <p role="status" className="font-bold text-muted">
              {t("loading")}
            </p>
          ) : (
            <>
              <p aria-live="polite" className="text-small font-extrabold">
                {list.things === 0 && list.unknown.length > 0
                  ? t("summaryNotCounted", { recipes: list.picked, counted: countedRecipes(list) })
                  : t("summary", { recipes: list.picked, things: list.things })}
                {list.making > list.picked && <> {t("makingTotal", { count: list.making })}</>}
                {list.gone.length > 0 && <> {t("goneSummary", { count: list.gone.length })}</>}
              </p>
              {list.used > 0 && (
                <p className="mt-1 text-fine text-muted">
                  {t("heldTaken", { count: list.used })}{" "}
                  <button type="button" onClick={change} className="link inline-flex min-h-11 cursor-pointer items-center font-extrabold">
                    {t("heldChange")}
                  </button>
                </p>
              )}
              {!snapshot.saving && <p className="mt-1 text-fine font-bold text-muted">{t("notSaved")}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="compact" onClick={copy}>
                  {copied ? t("copied") : t("copy")}
                </Button>
                <Button variant="quiet" size="compact" onClick={clear}>
                  {t("clear")}
                </Button>
                <span role="status" className="sr-only">
                  {copied ? t("copiedStatus") : ""}
                </span>
              </div>
              {manual !== null && (
                <label className="mt-2 block text-fine font-bold">
                  {t("copyManual")}
                  <textarea
                    readOnly
                    value={manual}
                    rows={8}
                    onFocus={(event) => event.target.select()}
                    className="mt-1 w-full rounded-ctl border border-line-strong bg-paper p-2 font-mono text-fine"
                  />
                </label>
              )}
              {hasToGet && (
                <>
                  <h3 className="mt-4 text-lead font-extrabold">{t("stillToGet")}</h3>
                  {list.sections.some((each) =>
                    LINE_KINDS.some((kind) => each.toGet[kind].some((line) => list.overlaps.notes.has(line.id))),
                  ) && <p className="mt-1 text-fine text-muted">{t("overlapNote")}</p>}
                  {list.sections.map((section) => (
                    <Lines
                      key={section.section}
                      section={section}
                      list={list}
                      ingredients={ingredients}
                      headings={list.sections.length > 1}
                    />
                  ))}
                </>
              )}
              {list.unknown.length > 0 && (
                <p className="mt-3 text-fine text-muted">
                  {t("notCounted", { names: unknownNames(list), count: list.unknown.length })}
                </p>
              )}
              {covered.length > 0 && (
                <>
                  <h3 className="mt-4 text-lead font-extrabold text-muted">{t("covered")}</h3>
                  <ul className="text-muted">
                    {covered.map((line) => (
                      <LineRow key={line.id} line={line} ingredients={ingredients} />
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
          {count > 0 && (
            <>
              <h3 className="mt-4 text-lead font-extrabold">{t("recipes", { count })}</h3>
              <ul ref={recipeList}>
                {shownRows.map((row) => (
                  <RecipeRow
                    key={row.key}
                    row={row}
                    ingredients={ingredients}
                    openLabel={label.open}
                    onLabel={onLabel}
                    onClose={onClose}
                  />
                ))}
              </ul>
              {!showAll && rows.length > RECIPES_FIRST && (
                <Button variant="secondary" size="compact" className="mt-2" onClick={revealAll}>
                  {t("showAll", { count: rows.length })}
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
