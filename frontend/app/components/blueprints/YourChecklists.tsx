"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ListChecks } from "lucide-react";
import { Bar } from "@/app/components/account/CollectionProgress";
import { ChecklistUndo } from "@/app/components/blueprints/ChecklistUndo";
import { useChecklists } from "@/app/components/blueprints/checklist-store";
import { Button, LeafHeading, buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { CHECKLIST_PATH } from "@/lib/blueprints";
import { CHECKLISTS_MAX, newestFirst, progressOf } from "@/lib/checklists";

const SHOWN = 4;

export function YourChecklists() {
  const t = useTranslations("checklists");
  const { lists, removed, saving } = useChecklists();
  const [all, setAll] = useState(false);
  const own = newestFirst(lists);
  const shown = all ? own : own.slice(0, SHOWN);

  return (
    <section aria-labelledby="your-checklists" className="flex flex-col gap-3">
      <LeafHeading id="your-checklists" title={t("title")} count={own.length || undefined} className="mb-0" />
      {removed && <ChecklistUndo />}
      {own.length === 0 && <p className="max-w-measure text-small text-muted">{t("blockLead")}</p>}
      {own.length > 0 && (
        <ul className="grid gap-x-6 sm:grid-cols-2">
          {shown.map((list) => {
            const { have, need } = progressOf(list);
            const progress = t("progress", { have, need });
            return (
              <li key={list.id} className="flex min-w-0 flex-col gap-1 border-b border-line pt-1 pb-3">
                <Link
                  href={`${CHECKLIST_PATH}?b=${list.id}`}
                  rel="nofollow"
                  className="link inline-flex min-h-11 items-center font-extrabold [overflow-wrap:anywhere]"
                >
                  {list.title || t("defaultName", { number: 1 })}
                </Link>
                <Bar found={have} total={need} label={progress} />
                <p className="text-fine text-muted tabular-nums">{progress}</p>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {own.length >= CHECKLISTS_MAX ? (
          <p className="text-small text-muted">{t("full", { max: CHECKLISTS_MAX })}</p>
        ) : (
          <Link href={CHECKLIST_PATH} className={buttonClasses({ variant: "secondary", size: "compact" })}>
            <ListChecks aria-hidden className="size-4" strokeWidth={2.4} />
            {t("make")}
          </Link>
        )}
        {own.length > shown.length && (
          <Button variant="quiet" size="compact" onClick={() => setAll(true)}>
            {t("seeAll", { count: own.length })}
          </Button>
        )}
        {own.length > 0 && <p className="text-fine text-muted">{saving ? t("savedHere") : t("notSaved")}</p>}
      </div>
    </section>
  );
}
