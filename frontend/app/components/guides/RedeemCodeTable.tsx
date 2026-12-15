import { getTranslations } from "next-intl/server";
import { getSiteFormatter } from "@/i18n/server-format";
import type { Locale } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { localize } from "@/lib/localize";
import { codeStatus, lastChecked, redeemUrl, type CodeStatus, type RedeemCode } from "@/lib/redeem-codes";
import { CodeHaveBox, CodeReportButton } from "./RedeemCodeMarks";

const CELL = "border-b border-line px-2.5 py-2 align-top";
const DONE = "group-has-[[data-have]:checked]/code:opacity-70";
const HEAD = "border-b-2 border-line px-2.5 py-2 text-left font-extrabold";
const TONE: Record<CodeStatus, string> = {
  active: "text-ink",
  unconfirmed: "text-muted",
  expired: "text-muted line-through",
  claimed: "text-muted line-through",
};
const REPORTABLE: readonly CodeStatus[] = ["active", "unconfirmed"];

export async function RedeemCodeTable({
  codes,
  today,
  locale,
}: {
  codes: readonly RedeemCode[];
  today: string;
  locale: Locale;
}) {
  const [t, format] = await Promise.all([getTranslations("codes"), getSiteFormatter()]);
  const now = Date.parse(`${today}T00:00:00Z`);
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeZone: "UTC" });
  const checked = lastChecked(codes);
  return (
    <section aria-labelledby="codes-table" className="mt-6">
      <h2 id="codes-table" className="scroll-mt-20">
        {t("title")}
      </h2>
      {checked && <p className="mt-1 text-small text-muted">{t("checked", { date: date(checked) })}</p>}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[50rem] border-collapse text-small">
          <thead>
            <tr>
              <th scope="col" className="w-px border-b-2 border-line px-1.5 py-2 text-center font-extrabold whitespace-nowrap">
                {t("have")}
              </th>
              {[t("code"), t("reward"), t("status"), t("until"), t("firstSeen"), t("reportHead")].map((head) => (
                <th key={head} scope="col" className={HEAD}>
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {codes.map((code) => {
              const status = codeStatus(code, now);
              return (
                <tr key={code.code} className="group/code has-[[data-have]:checked]:bg-panel">
                  <td className="border-b border-line px-1.5 py-1 align-middle">
                    <CodeHaveBox code={code.code} />
                  </td>
                  <th scope="row" className={cn(CELL, DONE, "text-left")}>
                    <a
                      href={redeemUrl(code.code, locale)}
                      target="_blank"
                      rel="noopener nofollow"
                      className="link font-mono font-bold tracking-wide"
                    >
                      {code.code}
                    </a>
                  </th>
                  <td className={cn(CELL, DONE)}>{localize(code.reward, locale)}</td>
                  <td className={cn(CELL, DONE, "font-extrabold whitespace-nowrap", TONE[status])}>
                    {t(`statuses.${status}`)}
                  </td>
                  <td className={cn(CELL, DONE, "whitespace-nowrap tabular-nums")}>
                    {code.until ? date(code.until) : t("noDate")}
                  </td>
                  <td className={cn(CELL, DONE, "whitespace-nowrap tabular-nums")}>
                    {code.firstSeen ? date(code.firstSeen) : t("noDate")}
                  </td>
                  <td className={cn(CELL, DONE)}>
                    {REPORTABLE.includes(status) && <CodeReportButton code={code.code} />}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
