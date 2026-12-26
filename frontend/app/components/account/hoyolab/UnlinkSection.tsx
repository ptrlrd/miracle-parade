"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button, buttonClasses } from "@/app/components/ui";
import type { Reason } from "@/lib/hoyolab";
import { ReasonText } from "./parts";

export interface UnlinkSectionProps {
  busy: boolean;
  failure: Reason | null;
  onUnlink: () => void;
}

export function UnlinkSection({ busy, failure, onUnlink }: UnlinkSectionProps) {
  const t = useTranslations("hoyolab.unlink");
  const [asking, setAsking] = useState(false);
  const question = useRef<HTMLParagraphElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);

  useEffect(() => {
    if (asking) question.current?.focus();
    else if (wasAsking.current) opener.current?.focus();
    wasAsking.current = asking;
  }, [asking]);

  return (
    <section className="flex flex-col items-start gap-3 border-t border-line-strong pt-6">
      <h3 className="text-subhead">{t("title")}</h3>
      <p className="max-w-measure text-small text-muted">{t("lead")}</p>
      {asking ? (
        <div role="group" aria-label={t("question")} className="flex w-full max-w-measure flex-col gap-3 rounded-ctl bg-note p-4">
          <p ref={question} tabIndex={-1} className="font-bold outline-none">
            {t("question")}
          </p>
          <p className="text-small">{t("questionBody")}</p>
          <div className="flex flex-wrap gap-3">
            <Button className="max-sm:w-full" disabled={busy} aria-busy={busy} onClick={onUnlink}>
              {t("yes")}
            </Button>
            <Button variant="secondary" className="max-sm:w-full" disabled={busy} onClick={() => setAsking(false)}>
              {t("no")}
            </Button>
          </div>
        </div>
      ) : (
        <button
          ref={opener}
          type="button"
          className={`${buttonClasses({ variant: "secondary" })} max-sm:w-full`}
          onClick={() => setAsking(true)}
        >
          {t("button")}
        </button>
      )}
      {failure && <ReasonText reason={failure} />}
    </section>
  );
}
