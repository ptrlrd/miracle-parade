"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChecklistEditor } from "@/app/components/blueprints/ChecklistEditor";
import { ChecklistUndo } from "@/app/components/blueprints/ChecklistUndo";
import { ChecklistView } from "@/app/components/blueprints/ChecklistView";
import {
  changeDraft,
  startChecklist,
  useChecklists,
  type ChecklistsSnapshot,
} from "@/app/components/blueprints/checklist-store";
import { Notice } from "@/app/components/contribute/shared";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { Button, buttonClasses } from "@/app/components/ui";
import { Link, useRouter } from "@/i18n/navigation";
import { BLUEPRINTS_PATH, CHECKLIST_PATH } from "@/lib/blueprints";
import { CHECKLISTS_MAX, defaultTitle } from "@/lib/checklists";

export function ChecklistPage() {
  return (
    <Suspense fallback={<Opening />}>
      <ChecklistFromUrl />
    </Suspense>
  );
}

function ChecklistFromUrl() {
  const id = useSearchParams().get("b");
  const [openedOn] = useState(id);
  return <ChecklistScreen id={id} snapshot={useChecklists()} arriving={id !== openedOn} />;
}

export function ChecklistScreen({
  id,
  snapshot,
  arriving = false,
}: {
  id: string | null;
  snapshot: ChecklistsSnapshot;
  arriving?: boolean;
}) {
  if (!snapshot.ready) return <Opening />;
  if (!id) return <NewChecklist snapshot={snapshot} />;
  const list = Object.hasOwn(snapshot.lists, id) ? snapshot.lists[id] : null;
  if (list) return <ChecklistView key={id} list={list} saving={snapshot.saving} arriving={arriving} />;
  return <MissingChecklist removedHere={snapshot.removed?.id === id} />;
}

function useCrumb() {
  const t = useTranslations("blueprints");
  return { href: BLUEPRINTS_PATH, label: t("title") };
}

function Opening() {
  const t = useTranslations("checklists");
  return (
    <>
      <PageBand crumb={useCrumb()} title={t("pageTitle")} compact />
      <PageBody>
        <p role="status" className="min-h-64 text-small text-muted">
          {t("loading")}
        </p>
      </PageBody>
    </>
  );
}

function MissingChecklist({ removedHere }: { removedHere: boolean }) {
  const t = useTranslations("checklists");
  return (
    <>
      <PageBand crumb={useCrumb()} title={t("pageTitle")} compact />
      <PageBody>
        <div className="flex flex-col items-start gap-3">
          {removedHere ? <ChecklistUndo focus /> : <p className="max-w-measure">{t("notHere")}</p>}
          <Link href={CHECKLIST_PATH} className={buttonClasses()}>
            {t("make")}
          </Link>
        </div>
      </PageBody>
    </>
  );
}

function NewChecklist({ snapshot }: { snapshot: ChecklistsSnapshot }) {
  const t = useTranslations("checklists");
  const router = useRouter();
  const { draft, lists, saving } = snapshot;
  const full = Object.keys(lists).length >= CHECKLISTS_MAX;
  const [asked, setAsked] = useState(false);
  const missingPieces = asked && draft.pieces.length === 0;

  function start() {
    const id = startChecklist(defaultTitle(lists, (number) => t("defaultName", { number })));
    if (id) router.push(`${CHECKLIST_PATH}?b=${id}`);
    else setAsked(true);
  }

  return (
    <>
      <PageBand crumb={useCrumb()} title={t("make")} lead={t("newLead")} compact />
      <PageBody>
        {full ? (
          <div className="flex flex-col items-start gap-3">
            <Notice>{t("full", { max: CHECKLISTS_MAX })}</Notice>
            <Link href={BLUEPRINTS_PATH} className={buttonClasses({ variant: "secondary" })}>
              {t("title")}
            </Link>
          </div>
        ) : (
          <div className="flex max-w-3xl flex-col gap-5">
            {!saving && <Notice tone="error">{t("notSaved")}</Notice>}
            <ChecklistEditor
              value={draft}
              invalid={missingPieces}
              onTitle={(title) => changeDraft((now) => ({ ...now, title }))}
              onCode={(code) => changeDraft((now) => ({ ...now, code }))}
              onPieces={(change) => changeDraft((now) => ({ ...now, pieces: change(now.pieces) }))}
              signInTo={CHECKLIST_PATH}
            />
            {missingPieces && <Notice tone="error">{t("needPieces")}</Notice>}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button onClick={start}>{t("start")}</Button>
              {saving && <p className="text-fine text-muted">{t("savedHere")}</p>}
            </div>
          </div>
        )}
      </PageBody>
    </>
  );
}
