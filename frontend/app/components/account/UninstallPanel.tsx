"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Button } from "@/app/components/ui";
import { editorApi, type UninstallSummary } from "@/lib/editor-api";

const REASONS = [
  "reinstalling",
  "bugs",
  "performance",
  "not-useful",
  "confusing",
  "missing-features",
  "stopped-playing",
  "not-working",
] as const;
const RETURNS = ["yes", "maybe", "no"] as const;

export function UninstallPanel() {
  const t = useTranslations("account.uninstall");
  const u = useTranslations("uninstall");
  const a = useTranslations("account.admin");
  const format = useSiteFormatter();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{
    attempt: number;
    data: UninstallSummary | null;
  } | null>(null);

  useEffect(() => {
    let current = true;
    editorApi
      .uninstallFeedback()
      .then((data) => {
        if (current) setLoaded({ attempt, data });
      })
      .catch(() => {
        if (current) setLoaded({ attempt, data: null });
      });
    return () => {
      current = false;
    };
  }, [attempt]);

  const result = loaded?.attempt === attempt ? loaded : null;
  const data = result?.data;

  return (
    <div className="flex max-w-[44rem] flex-col gap-5">
      <div>
        <h2>{t("title")}</h2>
        <p className="mt-1 text-small text-muted">{t("lead")}</p>
      </div>
      {!result && <p role="status">{t("loading")}</p>}
      {result && !data && (
        <div className="flex flex-col items-start gap-2">
          <p role="alert">{t("failed")}</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setAttempt(attempt + 1)}
          >
            {a("retry")}
          </Button>
        </div>
      )}
      {data && data.total === 0 && (
        <p className="text-small text-muted">{t("empty")}</p>
      )}
      {data && data.total > 0 && (
        <>
          <p className="font-bold">
            {t("total", { count: data.total })}
            {data.averageRating !== null && (
              <>
                {" "}
                · {t("average", { rating: format.number(data.averageRating) })}
              </>
            )}
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            <section>
              <h3 className="mb-1.5">{t("reasons")}</h3>
              <ul className="flex flex-col gap-1 text-small">
                {REASONS.map((reason) => (
                  <li
                    key={reason}
                    className="flex justify-between gap-3 border-b-2 border-dashed border-rule py-1"
                  >
                    <span>{u(`reasons.${reason}`)}</span>
                    <span className="font-bold tabular-nums">
                      {format.number(data.reasons[reason] ?? 0)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="mb-1.5">{t("wouldReturn")}</h3>
              <ul className="flex flex-col gap-1 text-small">
                {RETURNS.map((answer) => (
                  <li
                    key={answer}
                    className="flex justify-between gap-3 border-b-2 border-dashed border-rule py-1"
                  >
                    <span>{u(`return.${answer}`)}</span>
                    <span className="font-bold tabular-nums">
                      {format.number(data.wouldReturn[answer] ?? 0)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <section>
            <h3 className="mb-1.5">{t("recent")}</h3>
            <ul className="flex flex-col">
              {data.recent.map((row) => (
                <li
                  key={row.id}
                  className="flex flex-col gap-1 border-b-2 border-dashed border-rule py-2.5 text-small"
                >
                  <p className="text-fine text-muted">
                    {format.dateTime(new Date(row.createdAt), {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                    {row.rating !== null && (
                      <> · {t("rating", { rating: row.rating })}</>
                    )}
                    {row.wouldReturn && (
                      <>
                        {" "}
                        ·{" "}
                        {u(
                          `return.${row.wouldReturn as (typeof RETURNS)[number]}`,
                        )}
                      </>
                    )}
                    {row.appVersion && (
                      <> · {t("version", { version: row.appVersion })}</>
                    )}
                  </p>
                  {row.reason && (
                    <p className="font-bold">
                      {u(`reasons.${row.reason as (typeof REASONS)[number]}`)}
                    </p>
                  )}
                  {row.reasonDetail && <p>{row.reasonDetail}</p>}
                  {row.improvement && (
                    <p className="whitespace-pre-line">{row.improvement}</p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
