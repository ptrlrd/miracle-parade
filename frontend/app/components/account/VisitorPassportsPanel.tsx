"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Notice } from "@/app/components/contribute/shared";
import { ConfirmButton } from "@/app/components/tools/FriendBoard";
import { Status } from "@/app/components/ui";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { editorApi, type VisitorPassportRow } from "@/lib/editor-api";
import { scriptLang } from "@/lib/text-lang";

const ZONE = "America/Los_Angeles";

export function VisitorPassportsPanel() {
  const t = useTranslations("account.market.passports");
  const fb = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const format = useSiteFormatter();
  const uid = useId();
  const [rows, setRows] = useState<VisitorPassportRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let current = true;
    editorApi
      .visitorPassports()
      .then((found) => {
        if (current) setRows(found.passports);
      })
      .catch(() => {
        if (current) setRows([]);
      });
    return () => {
      current = false;
    };
  }, [turn]);

  async function remove(token: string) {
    try {
      await editorApi.deleteVisitorPassport(token);
      setFailed(false);
    } catch {
      setFailed(true);
    }
    setTurn((value) => value + 1);
  }

  if (rows === null) return null;
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: ZONE });

  return (
    <section aria-labelledby={`${uid}-title`} className="panel flex flex-col gap-2.5">
      <h2 id={`${uid}-title`} className="text-subhead">
        {t("title")}
      </h2>
      {failed && <Notice tone="error">{fb("errors.failed")}</Notice>}
      {rows.length === 0 ? (
        <p className="text-small text-muted">{t("empty")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] border-collapse text-left text-fine tabular-nums">
            <thead>
              <tr>
                {(["name", "starCode", "server", "created", "saved", "reports"] as const).map((column) => (
                  <th key={column} scope="col" className="border-b-2 border-line px-2 py-1 font-extrabold">
                    {t(`cols.${column}`)}
                  </th>
                ))}
                <td className="border-b-2 border-line" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="border-b border-line px-2 py-1 font-bold break-words" lang={scriptLang(row.name)}>
                    {row.name}
                    {row.hidden && (
                      <>
                        {" "}
                        <Status kind="updated">{t("hidden")}</Status>
                      </>
                    )}
                  </td>
                  <td className="border-b border-line px-2 py-1 break-all">{row.starCode}</td>
                  <td className="border-b border-line px-2 py-1">
                    {row.server ? serverName(row.server as "america" | "europe" | "asia" | "tw") : ""}
                  </td>
                  <td className="border-b border-line px-2 py-1">{when(row.createdAt)}</td>
                  <td className="border-b border-line px-2 py-1">{when(row.savedAt)}</td>
                  <td className="border-b border-line px-2 py-1">{row.reports}</td>
                  <td className="border-b border-line px-2 py-1">
                    <ConfirmButton
                      danger
                      label={fb("remove")}
                      confirmLabel={fb("removeYes")}
                      cancelLabel={fb("keep")}
                      onConfirm={() => void remove(row.token)}
                    />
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
