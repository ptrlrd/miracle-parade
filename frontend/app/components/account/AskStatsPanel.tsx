"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { editorApi, type AskVia, type AskedQuestionRow } from "@/lib/editor-api";

export function AskStatsPanel() {
  const t = useTranslations("account.askStats");
  const format = useSiteFormatter();
  const [loaded, setLoaded] = useState<{ enabled: boolean; via?: AskVia; questions: AskedQuestionRow[] } | "failed" | null>(
    null,
  );

  useEffect(() => {
    let current = true;
    editorApi
      .askTop()
      .then((found) => {
        if (current) setLoaded(found);
      })
      .catch(() => {
        if (current) setLoaded("failed");
      });
    return () => {
      current = false;
    };
  }, []);

  return (
    <section className="flex max-w-[44rem] flex-col gap-2">
      <div>
        <h2>{t("title")}</h2>
        <p className="mt-1 text-small text-muted">{t("lead")}</p>
      </div>
      {loaded === null && <p role="status">{t("loading")}</p>}
      {loaded === "failed" && <p role="alert">{t("failed")}</p>}
      {loaded && loaded !== "failed" && !loaded.enabled && <p className="text-small">{t("off")}</p>}
      {loaded && loaded !== "failed" && loaded.questions.length === 0 && (
        <p className="rounded-ctl bg-panel px-3 py-4 text-small text-muted">{t("empty")}</p>
      )}
      {loaded && loaded !== "failed" && loaded.via && loaded.questions.length > 0 && (
        <p className="text-small tabular-nums">
          {t("split", {
            notes: format.number(loaded.via.notes),
            cache: format.number(loaded.via.cache),
            model: format.number(loaded.via.model),
          })}
        </p>
      )}
      {loaded && loaded !== "failed" && loaded.questions.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[26rem] border-collapse text-left text-small tabular-nums">
            <thead>
              <tr>
                {[
                  t("cols.question"),
                  t("cols.locale"),
                  t("cols.hits"),
                  t("cols.via"),
                  t("cols.covered"),
                  t("cols.last"),
                ].map((head) => (
                  <th key={head} scope="col" className="border-b-2 border-line px-2 py-1 font-extrabold">
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loaded.questions.map((row) => (
                <tr key={`${row.locale}:${row.question}`}>
                  <td className="border-b border-line px-2 py-1 break-words">{row.question}</td>
                  <td className="border-b border-line px-2 py-1">{row.locale}</td>
                  <td className="border-b border-line px-2 py-1">{format.number(row.hits)}</td>
                  <td className="border-b border-line px-2 py-1">
                    {row.via ? `${row.via.notes} / ${row.via.cache} / ${row.via.model}` : ""}
                  </td>
                  <td className="border-b border-line px-2 py-1">{row.covered ? t("yes") : t("no")}</td>
                  <td className="border-b border-line px-2 py-1">
                    {row.lastAsked ? format.dateTime(new Date(row.lastAsked), { month: "short", day: "numeric" }) : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
