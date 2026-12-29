import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { ExternalLink } from "lucide-react";
import { getSiteFormatter } from "@/i18n/server-format";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { CopyText, LeafHeading, UnknownSlip, type LeafTone } from "@/app/components/ui";
import { listEntities } from "@/lib/api";
import { cn } from "@/lib/cn";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import {
  codeStatus,
  lastChecked,
  redeemUrl,
  rewardParts,
  type CodeStatus,
  type RedeemCode,
} from "@/lib/redeem-codes";
import type { Entity } from "@/types/game-data";
import { CodeEnd } from "./CodeEnd";
import { CodeHaveBox, CodeReportButton } from "./RedeemCodeMarks";

const CELL = "border-b border-line px-2.5 py-2 align-top";
const DONE = "group-has-[[data-have]:checked]/code:opacity-70";
const HEAD = "border-b-2 border-line px-2.5 py-2 text-left font-extrabold";
const STATUS_TONE: Record<CodeStatus, string> = {
  active: "bg-tag-positive text-tag-positive-ink",
  unconfirmed: "bg-note text-ink",
  expired: "bg-panel-edge text-muted line-through",
  claimed: "bg-panel-edge text-muted line-through",
};
const REPORTABLE: readonly CodeStatus[] = ["active", "unconfirmed"];
const REWARD_KINDS = ["currency", "forage", "item"] as const;

async function rewardLookup(): Promise<Map<string, Entity>> {
  const lists = await Promise.all(REWARD_KINDS.map((kind) => listEntities(kind)));
  const byName = new Map<string, Entity>();
  for (const entity of lists.flat()) {
    const name = entity.name.eng?.trim().toLowerCase();
    if (name && !byName.has(name)) byName.set(name, entity);
  }
  return byName;
}

function StatusPill({ status, label }: { status: CodeStatus; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-ctl px-2.5 py-px text-fine font-extrabold whitespace-nowrap",
        STATUS_TONE[status],
      )}
    >
      {label}
    </span>
  );
}

export async function RedeemCodeTable({
  codes,
  today,
  locale,
  tone = "action",
}: {
  codes: readonly RedeemCode[];
  today: string;
  locale: Locale;
  tone?: LeafTone;
}) {
  const [t, board, format, lookup] = await Promise.all([
    getTranslations("codes"),
    getTranslations("codeBoard"),
    getSiteFormatter(),
    rewardLookup(),
  ]);
  const now = Date.parse(`${today}T00:00:00Z`);
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: "long", timeZone: "UTC" });
  const checked = lastChecked(codes);
  const day = (value: string | null): ReactNode => (value ? date(value) : <UnknownSlip />);
  const end = (code: RedeemCode, sentence = false): ReactNode =>
    code.until ? (
      <CodeEnd until={code.until} open={REPORTABLE.includes(codeStatus(code, now))} sentence={sentence} />
    ) : (
      <span className="text-muted">{t("noEnd")}</span>
    );
  const copyLabel = (code: string) => board("copy", { code });

  const reward = (code: RedeemCode): ReactNode => {
    const text = code.reward?.eng ?? localize(code.reward, locale);
    if (!text) return <UnknownSlip />;
    return rewardParts(text).map((part, at) => {
      const entity = lookup.get(part.name.toLowerCase());
      const amount = part.amount !== null ? ` ×${format.number(part.amount)}` : "";
      return (
        <span key={`${part.name}-${at}`}>
          {at > 0 && ", "}
          {entity ? (
            <Link href={entityHref(entity)} className="link font-bold">
              {localize(entity.name, locale)}
            </Link>
          ) : (
            <span lang="en">{part.name}</span>
          )}
          <span className="whitespace-nowrap tabular-nums">{amount}</span>
        </span>
      );
    });
  };

  return (
    <section aria-labelledby="codes-table" className="mt-6 scroll-mt-20">
      <LeafHeading id="codes-table" title={t("title")} tone={tone} variant="article" className="mb-1" />
      {checked && <p className="text-small text-muted">{t("checked", { date: date(checked) })}</p>}

      <ul className="mt-3 flex flex-col gap-2.5 lg:hidden">
        {codes.map((code) => {
          const status = codeStatus(code, now);
          return (
            <li key={code.code} className="group/code panel flex flex-col gap-1.5 p-3">
              <div className="flex items-center gap-1.5">
                <a
                  href={redeemUrl(code.code, locale)}
                  target="_blank"
                  rel="noopener nofollow"
                  className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-ctl border-2 border-line bg-paper px-3.5 font-mono text-base font-bold tracking-wide text-ink hover:border-line-strong"
                >
                  <span className="min-w-0 [overflow-wrap:anywhere]">{code.code}</span>
                  <ExternalLink aria-hidden className="size-4 flex-none text-muted" strokeWidth={2.4} />
                </a>
                <CopyText text={code.code} label={copyLabel(code.code)} bare />
              </div>
              <p className={cn("text-small", DONE)}>{reward(code)}</p>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-fine">
                <span className={cn("inline-flex flex-wrap items-center gap-x-2", DONE)}>
                  <StatusPill status={status} label={t(`statuses.${status}`)} />
                  <span className="tabular-nums">{end(code, true)}</span>
                </span>
                <span className="ml-auto inline-flex flex-wrap items-center justify-end gap-x-2.5">
                  {REPORTABLE.includes(status) && <CodeReportButton code={code.code} />}
                  <CodeHaveBox code={code.code} labeled />
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-3 hidden overflow-x-auto lg:block">
        <table className="w-full border-collapse text-small">
          <thead>
            <tr>
              <th scope="col" className="w-px border-b-2 border-line px-1.5 py-2 text-center font-extrabold whitespace-nowrap">
                {t("have")}
              </th>
              {[t("code"), t("reward"), t("status"), t("until"), t("reportHead")].map((head) => (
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
                    <span className="inline-flex items-center gap-1.5">
                      <a
                        href={redeemUrl(code.code, locale)}
                        target="_blank"
                        rel="noopener nofollow"
                        className="link inline-flex min-h-11 items-center font-mono sm:min-h-8 font-bold tracking-wide"
                      >
                        {code.code}
                      </a>
                      <CopyText text={code.code} label={copyLabel(code.code)} bare />
                    </span>
                  </th>
                  <td className={cn(CELL, DONE)}>{reward(code)}</td>
                  <td className={cn(CELL, DONE)}>
                    <StatusPill status={status} label={t(`statuses.${status}`)} />
                  </td>
                  <td className={cn(CELL, DONE, "tabular-nums")}>
                    {end(code)}
                    {code.firstSeen && (
                      <span className="block text-fine whitespace-nowrap text-muted">
                        {t("firstSeen")}: {day(code.firstSeen)}
                      </span>
                    )}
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
