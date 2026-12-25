"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Pencil, Trash2 } from "lucide-react";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Bar } from "@/app/components/account/CollectionProgress";
import { CopyBlueprintCode, usePieceLookup, type PieceLookup } from "@/app/components/blueprints/BlueprintParts";
import { ChecklistEditor } from "@/app/components/blueprints/ChecklistEditor";
import { ChecklistRowItem } from "@/app/components/blueprints/ChecklistRowItem";
import { changeChecklist, removeChecklist } from "@/app/components/blueprints/checklist-store";
import { usePieceFacts, type FactsAnswer } from "@/app/components/blueprints/piece-facts-loader";
import { Notice } from "@/app/components/contribute/shared";
import { useFoundMap, type FoundMap } from "@/app/components/found/found-store";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { Button, IconTile, JumpRow, LeafHeading, type JumpItem } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { BLUEPRINTS_PATH, CHECKLIST_PATH } from "@/lib/blueprints";
import {
  cleanCode,
  cleanTitle,
  countOf,
  progressOf,
  setHave,
  tickPiece,
  withPieces,
  type Checklist,
  type ChecklistPiece,
  type PieceCounts,
} from "@/lib/checklists";
import { materialCatalogOf } from "@/lib/crafting";
import { arrangeChecklist, stillMissing, type ChecklistRow, type MaterialLine } from "@/lib/piece-facts";

const NAMES_SHOWN = 2;
const SECTION_CLASSES = "mb-8 min-w-0 scroll-mt-[calc(var(--jump-height,3rem)-0.5rem)]";
const BESIDE_PIECES =
  "lg:sticky lg:top-[calc(5rem+var(--jump-height,3rem))] lg:col-start-2 lg:max-h-[calc(100dvh-9rem)] lg:self-start lg:overflow-y-auto";
const NO_MATERIALS = materialCatalogOf([]);

export function ChecklistView({
  list,
  saving,
  arriving = false,
}: {
  list: Checklist;
  saving: boolean;
  arriving?: boolean;
}) {
  const t = useTranslations("checklists");
  const tb = useTranslations("blueprints");
  const lookup = usePieceLookup();
  const answer = usePieceFacts();
  const found = useFoundMap();
  const [editing, setEditing] = useState(false);
  const [haveAtOpen, setHaveAtOpen] = useState(list.have);
  const heading = useRef<HTMLSpanElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const wasEditing = useRef(editing);
  const { have, need } = progressOf(list);
  const progress = t("progress", { have, need });

  useEffect(() => {
    if (!arriving) return;
    window.scrollTo({ top: 0, behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
  }, [arriving]);

  useEffect(() => {
    if (wasEditing.current === editing) return;
    wasEditing.current = editing;
    window.scrollTo({ top: 0 });
    body.current?.focus({ preventScroll: true });
  }, [editing]);

  function retry() {
    if (answer.failed) answer.retry();
    if (lookup.failed) lookup.retry();
  }

  return (
    <>
      <PageBand
        crumb={{ href: BLUEPRINTS_PATH, label: tb("title") }}
        title={
          <span ref={heading} tabIndex={-1} className="outline-none [overflow-wrap:anywhere]">
            {list.title || t("defaultName", { number: 1 })}
          </span>
        }
        compact
      >
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <p role="status" className="text-small font-bold tabular-nums">
            {progress}
          </p>
          <div className="min-w-32 flex-1 sm:max-w-80">
            <Bar found={have} total={need} label={progress} />
          </div>
          {list.code && <CopyBlueprintCode code={list.code} />}
        </div>
      </PageBand>
      <PageBody tight>
        <div ref={body} tabIndex={-1} className="flex flex-col gap-3 outline-none sm:gap-4">
          {!saving && <Notice tone="error">{t("notSaved")}</Notice>}
          {editing ? (
            <EditChecklist
              list={list}
              onDone={() => {
                setHaveAtOpen(list.have);
                setEditing(false);
              }}
            />
          ) : (
            <>
              {have === need && <Notice tone="done">{t("allDone")}</Notice>}
              <ChecklistSections
                list={list}
                haveAtOpen={haveAtOpen}
                answer={answer}
                lookup={lookup}
                found={found}
                onRetry={retry}
              />
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-4">
                <Button variant="secondary" size="compact" onClick={() => setEditing(true)}>
                  <Pencil aria-hidden className="size-4" strokeWidth={2.4} />
                  {t("edit")}
                </Button>
                <Button variant="quiet" size="compact" onClick={() => removeChecklist(list.id)}>
                  <Trash2 aria-hidden className="size-4" strokeWidth={2.4} />
                  {t("remove")}
                </Button>
                {saving && <p className="text-fine text-muted">{t("savedHere")}</p>}
              </div>
            </>
          )}
        </div>
      </PageBody>
    </>
  );
}

function EditChecklist({ list, onDone }: { list: Checklist; onDone: () => void }) {
  const t = useTranslations("checklists");
  const [title, setTitle] = useState(list.title);
  const [code, setCode] = useState(list.code);
  const { id } = list;
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <h2 className="text-heading">{t("editTitle")}</h2>
      <ChecklistEditor
        value={{ title, code, pieces: list.pieces }}
        keepOne
        signInTo={`${CHECKLIST_PATH}?b=${id}`}
        onTitle={(next) => {
          setTitle(next);
          const cleaned = cleanTitle(next);
          if (cleaned) changeChecklist(id, (now) => ({ ...now, title: cleaned }));
        }}
        onCode={(next) => {
          setCode(next);
          changeChecklist(id, (now) => ({ ...now, code: cleanCode(next) }));
        }}
        onPieces={(change) => changeChecklist(id, (now) => withPieces(now, change(now.pieces)))}
      />
      <Button className="self-start" onClick={onDone}>
        {t("doneEditing")}
      </Button>
    </div>
  );
}

export interface ChecklistSectionsProps {
  list: Checklist;
  haveAtOpen: PieceCounts;
  answer: FactsAnswer;
  lookup: Pick<PieceLookup, "index" | "failed">;
  found: FoundMap;
  onRetry: () => void;
}

interface Section {
  id: string;
  jump: string;
  title: string;
  count: number;
  rows: number;
  body: ReactNode;
}

export function ChecklistSections({ list, haveAtOpen, answer, lookup, found, onRetry }: ChecklistSectionsProps) {
  const t = useTranslations("checklists");
  const format = useSiteFormatter();
  const { id, pieces, have } = list;
  const { facts } = answer;
  const { index } = lookup;
  const catalog = useMemo(() => (facts ? materialCatalogOf(facts.materials) : NO_MATERIALS), [facts]);
  const arranged = useMemo(
    () => (facts ? arrangeChecklist(pieces, have, haveAtOpen, facts) : null),
    [pieces, have, haveAtOpen, facts],
  );
  const onHave = useCallback(
    (ref: string, count: number) => changeChecklist(id, (now) => setHave(now, ref, count)),
    [id],
  );
  const onTick = useCallback(
    (ref: string, ticked: boolean) => changeChecklist(id, (now) => tickPiece(now, ref, ticked)),
    [id],
  );
  const nameOf = (piece: ChecklistPiece) => index?.get(piece.ref)?.name || piece.name || t("noName");

  const pieceList = (shown: readonly ChecklistPiece[]) => (
    <ul>
      {shown.map((piece) => (
        <ChecklistRowItem
          key={piece.ref}
          piece={piece}
          have={countOf(have, piece)}
          fact={facts?.pieces[piece.ref]}
          factsKnown={facts !== null}
          materials={catalog}
          entry={index?.get(piece.ref)}
          gone={index !== null && !index.has(piece.ref)}
          found={Object.hasOwn(found, piece.ref)}
          onHave={onHave}
          onTick={onTick}
        />
      ))}
    </ul>
  );
  const rowList = (rows: readonly ChecklistRow[]) => pieceList(rows.map((row) => row.piece));
  const failed = (answer.failed || lookup.failed) && (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-ctl bg-note px-3.5 py-2.5 text-small"
    >
      <p className="min-w-0 flex-1 basis-60 font-bold">
        {answer.failed ? t("dataFailed") : t("namesFailed")}
      </p>
      <Button variant="secondary" size="compact" onClick={onRetry}>
        {t("retry")}
      </Button>
    </div>
  );

  if (!arranged) {
    return (
      <>
        {failed || (
          <p role="status" className="text-small text-muted">
            {t("factsLoading")}
          </p>
        )}
        <section aria-labelledby="checklist-pieces">
          <LeafHeading id="checklist-pieces" title={t("piecesTitle")} className="mb-1" />
          {pieceList(pieces)}
        </section>
      </>
    );
  }

  const buying = arranged.buy.flatMap((group) => group.rows);
  const shops = arranged.buy.map((group) => (
    <div key={group.shop} className="mt-4 first:mt-0">
      <h3 className="text-subhead">
        {group.href ? (
          <Link href={group.href} className="link">
            {group.shop}
          </Link>
        ) : (
          group.shop
        )}
      </h3>
      {rowList(group.rows)}
      {group.totals.map(({ currency, amount }) => (
        <p key={currency} className="py-1.5 text-small font-extrabold tabular-nums">
          {t("buyTotal", { amount: format.number(amount), currency })}
        </p>
      ))}
    </div>
  ));
  const possible: Section[] = [
    {
      id: "craft",
      jump: t("craft"),
      title: t("craft"),
      count: stillMissing(arranged.craft),
      rows: arranged.craft.length,
      body: rowList(arranged.craft),
    },
    { id: "buy", jump: t("buy"), title: t("buy"), count: stillMissing(buying), rows: buying.length, body: shops },
    {
      id: "other-ways",
      jump: t("other"),
      title: t("otherTitle"),
      count: stillMissing(arranged.other),
      rows: arranged.other.length,
      body: rowList(arranged.other),
    },
    {
      id: "no-source",
      jump: t("noSource"),
      title: t("noSource"),
      count: stillMissing(arranged.none),
      rows: arranged.none.length,
      body: rowList(arranged.none),
    },
    {
      id: "got-it",
      jump: t("done"),
      title: t("done"),
      count: arranged.done.length - stillMissing(arranged.done),
      rows: arranged.done.length,
      body: rowList(arranged.done),
    },
  ];
  const sections = possible.filter((section) => section.rows > 0);
  const crafting = arranged.craft.length > 0;
  const { materials } = arranged;
  const chips: JumpItem[] = sections.map((section) => ({
    id: section.id,
    label: section.jump,
    count: section.count,
  }));
  if (materials.length > 0) {
    chips.splice(crafting ? 1 : 0, 0, { id: "materials", label: t("materials"), count: materials.length });
  }
  const materialsPanel = materials.length > 0 && (
    <section
      id="materials"
      aria-labelledby="materials-title"
      style={{ gridRow: `1 / span ${sections.length + 1}` }}
      className={`${SECTION_CLASSES} ${BESIDE_PIECES}`}
    >
      <LeafHeading id="materials-title" title={t("materialsTitle")} count={materials.length} className="mb-1" />
      <MaterialList lines={materials} nameOf={nameOf} />
    </section>
  );

  return (
    <>
      {chips.length > 1 && <JumpRow label={t("jump")} chips={chips} />}
      {failed}
      <div
        style={{ gridTemplateRows: `repeat(${sections.length}, auto) 1fr` }}
        className={
          materials.length > 0 ? "lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-x-10" : undefined
        }
      >
        {!crafting && materialsPanel}
        {sections.map((section) => (
          <Fragment key={section.id}>
            <section
              id={section.id}
              aria-labelledby={`${section.id}-title`}
              className={`${SECTION_CLASSES} lg:col-start-1`}
            >
              <LeafHeading
                id={`${section.id}-title`}
                title={section.title}
                count={section.count}
                className="mb-1"
              />
              {section.body}
            </section>
            {section.id === "craft" && materialsPanel}
          </Fragment>
        ))}
      </div>
    </>
  );
}

function MaterialList({
  lines,
  nameOf,
}: {
  lines: readonly MaterialLine[];
  nameOf: (piece: ChecklistPiece) => string;
}) {
  const t = useTranslations("checklists");
  const format = useSiteFormatter();
  return (
    <ul>
      {lines.map(({ material, qty, neededFor }) => {
        const names = neededFor.slice(0, NAMES_SHOWN).map(nameOf).join(", ");
        const more = neededFor.length - NAMES_SHOWN;
        return (
          <li
            key={material.key}
            data-material={material.key}
            className="flex items-center gap-2.5 border-b border-line py-2 last:border-b-0"
          >
            <IconTile
              entity={
                material.kind
                  ? {
                      id: material.key,
                      kind: material.kind,
                      ...(material.icon ? { icon: material.icon } : {}),
                      ...(material.category ? { category: material.category } : {}),
                    }
                  : undefined
              }
              size="sm"
            />
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              {material.href ? (
                <Link href={material.href} className="link block leading-tight font-extrabold">
                  {material.name}
                </Link>
              ) : (
                <span className="block leading-tight font-extrabold">{material.name}</span>
              )}
              <span className="block text-fine text-muted">
                {more > 0 ? t("neededMore", { names, count: more }) : t("neededFor", { names })}
              </span>
            </span>
            <span className="font-display text-lead font-extrabold tabular-nums">×{format.number(qty)}</span>
          </li>
        );
      })}
    </ul>
  );
}
