"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Check, Flag } from "lucide-react";
import { ASK_REPORT_NOTE_MAX, ASK_REPORT_REASONS, type AskReportReason } from "@/lib/ask-site";
import { buttonClasses } from "@/app/components/ui/Button";
import { cn } from "@/lib/cn";
import { askSiteReport } from "@/lib/editor-api";

const CHIP =
  "min-h-9 cursor-pointer rounded-full border-2 px-3 text-fine font-bold transition-colors duration-150";
const QUIET =
  "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-2 text-fine font-bold text-muted transition-colors duration-150 hover:text-ink";

export function AskReport({
  token,
  reported,
  onReported,
}: {
  token: string;
  reported: boolean;
  onReported: () => void;
}) {
  const t = useTranslations("askSite.report");
  const form = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<AskReportReason | null>(null);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<"limit" | "failed" | null>(null);

  if (reported) {
    return (
      <p role="status" className="inline-flex min-h-9 items-center gap-1.5 px-2 text-fine font-bold text-muted">
        <Check aria-hidden className="size-3.5" strokeWidth={2.6} />
        {t("done")}
      </p>
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setProblem(null);
    const outcome = await askSiteReport(token, reason, note);
    setSending(false);
    if (outcome === "ok" || outcome === "already") onReported();
    else setProblem(outcome);
  }

  if (!open) {
    return (
      <button type="button" aria-expanded={false} aria-controls={form} onClick={() => setOpen(true)} className={QUIET}>
        <Flag aria-hidden className="size-3.5" strokeWidth={2.4} />
        {t("open")}
      </button>
    );
  }

  return (
    <form
      id={form}
      onSubmit={submit}
      className="flex max-w-[85%] flex-col gap-2 rounded-[1.1rem] border-2 border-line bg-paper px-3 py-2.5"
    >
      <fieldset className="flex flex-col gap-1.5">
        <legend className="text-fine font-extrabold">{t("why")}</legend>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {ASK_REPORT_REASONS.map((each) => (
            <button
              key={each}
              type="button"
              aria-pressed={reason === each}
              onClick={() => setReason(reason === each ? null : each)}
              className={cn(
                CHIP,
                reason === each ? "border-action-press bg-action text-action-ink" : "border-line bg-chip hover:border-line-strong",
              )}
            >
              {t(`reasons.${each}`)}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1 text-fine font-extrabold">
        {t("note")}
        <textarea
          value={note}
          maxLength={ASK_REPORT_NOTE_MAX}
          rows={2}
          onChange={(event) => setNote(event.target.value)}
          className="resize-none rounded-ctl border-2 border-line bg-paper px-2.5 py-1.5 text-small font-normal text-ink hover:border-line-strong"
        />
      </label>
      {problem && (
        <p role="alert" className="text-fine font-bold">
          {t(problem)}
        </p>
      )}
      <div className="flex gap-1.5">
        <button
          type="submit"
          disabled={sending}
          className={buttonClasses({ size: "sm" })}
        >
          {t("send")}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setProblem(null);
          }}
          className={buttonClasses({ variant: "secondary", size: "sm" })}
        >
          {t("cancel")}
        </button>
      </div>
    </form>
  );
}
