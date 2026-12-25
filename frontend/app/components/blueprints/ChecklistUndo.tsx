"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { restoreChecklist, useChecklists } from "@/app/components/blueprints/checklist-store";

export function ChecklistUndo({ focus = false }: { focus?: boolean }) {
  const t = useTranslations("checklists");
  const { removed } = useChecklists();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focus) button.current?.focus({ preventScroll: true });
  }, [focus]);
  if (!removed) return null;
  return (
    <div role="status" className="flex max-w-full flex-wrap items-center gap-x-3 rounded-ctl bg-note px-3.5 text-small font-bold">
      <span className="min-w-0 py-2.5 [overflow-wrap:anywhere]">{t("removed", { title: removed.title })}</span>
      <button
        ref={button}
        type="button"
        onClick={restoreChecklist}
        className="link inline-flex min-h-11 cursor-pointer items-center font-extrabold"
      >
        {t("undo")}
      </button>
    </div>
  );
}
