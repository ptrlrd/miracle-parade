"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Button } from "@/app/components/ui";
import { editorApi, type ReportedCode } from "@/lib/editor-api";

export function CodeReportsPanel() {
  const t = useTranslations("account.codeReports");
  const a = useTranslations("account.admin");
  const format = useSiteFormatter();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{
    attempt: number;
    codes: ReportedCode[] | null;
  } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [problem, setProblem] = useState<"handleFailed" | "expireFailed" | null>(null);

  useEffect(() => {
    let current = true;
    editorApi
      .codeReports()
      .then((found) => {
        if (current) setLoaded({ attempt, codes: found.codes });
      })
      .catch(() => {
        if (current) setLoaded({ attempt, codes: null });
      });
    return () => {
      current = false;
    };
  }, [attempt]);

  const result = loaded?.attempt === attempt ? loaded : null;
  const codes = result?.codes;

  async function settle(code: string, send: (code: string) => Promise<unknown>, failure: "handleFailed" | "expireFailed") {
    setBusy(code);
    setProblem(null);
    try {
      await send(code);
      setLoaded(
        (now) =>
          now && {
            ...now,
            codes: now.codes?.filter((row) => row.code !== code) ?? null,
          },
      );
      setAsking(null);
    } catch {
      setProblem(failure);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex max-w-[44rem] flex-col gap-4">
      <div>
        <h2>{t("title")}</h2>
        <p className="mt-1 text-small text-muted">{t("lead")}</p>
      </div>
      {!result && <p role="status">{t("loading")}</p>}
      {result && !codes && (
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
      {codes && codes.length === 0 && (
        <p className="text-small text-muted">{t("empty")}</p>
      )}
      {codes && codes.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] text-left text-small">
            <thead>
              <tr className="border-b-2 border-line-strong font-display">
                <th scope="col" className="py-1.5 pr-3">
                  {t("code")}
                </th>
                <th scope="col" className="py-1.5 pl-3 text-right">
                  {t("reports")}
                </th>
                <th scope="col" className="py-1.5 pl-3">
                  {t("last")}
                </th>
                <th scope="col" className="py-1.5 pl-3">
                  <span className="sr-only">{t("actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {codes.map((row) => (
                <tr
                  key={row.code}
                  className="border-b border-rule"
                >
                  <th
                    scope="row"
                    className="py-1.5 pr-3 font-mono font-bold tracking-wide"
                  >
                    {row.code}
                  </th>
                  <td className="py-1.5 pl-3 text-right font-bold tabular-nums">
                    {format.number(row.reports)}
                  </td>
                  <td className="py-1.5 pl-3 whitespace-nowrap">
                    {format.dateTime(new Date(row.lastReportedAt), {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </td>
                  <td className="py-1.5 pl-3 text-right">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {asking === row.code ? (
                        <>
                          <span className="font-bold">{t("expireConfirm", { code: row.code })}</span>
                          <Button
                            size="sm"
                            disabled={busy !== null}
                            onClick={() => void settle(row.code, editorApi.expireCode, "expireFailed")}
                          >
                            {t("expire")}
                          </Button>
                          <Button variant="quiet" size="sm" disabled={busy !== null} onClick={() => setAsking(null)}>
                            {t("cancel")}
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={busy !== null}
                            onClick={() => void settle(row.code, editorApi.clearCodeReports, "handleFailed")}
                          >
                            {t("handled")}
                          </Button>
                          <Button variant="secondary" size="sm" disabled={busy !== null} onClick={() => setAsking(row.code)}>
                            {t("expire")}
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {problem && <p role="alert">{t(problem)}</p>}
    </div>
  );
}
