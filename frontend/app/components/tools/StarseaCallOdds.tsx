"use client";

import { useId, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { roundButtonClasses } from "@/app/components/tools/calculator-parts";
import { LeafHeading } from "@/app/components/ui";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { formatRate, duplicateYield, expectedYield, expectedYieldOf } from "@/lib/starsea-odds";
import type { CallPool } from "@/lib/starsea-call";

const MAX_DUPLICATES = 999;
const QUALITIES = ["Miracle", "Stellar", "Rare", "Uncommon"];

export function useQualityLabel(): (quality: string) => string {
  const t = useTranslations("starseaCall.odds.qualities");
  return (quality) => (QUALITIES.includes(quality) ? t(quality as "Miracle") : quality);
}

export function RateMark({ derived }: { derived: boolean }) {
  const t = useTranslations("starseaCall.odds");
  if (!derived) return null;
  return (
    <>
      <span aria-hidden>*</span>
      <span className="sr-only">{t("derived")}</span>
    </>
  );
}

function amountLabel(amounts: number[], currency: string, number: Intl.NumberFormat): string {
  const low = Math.min(...amounts);
  const high = Math.max(...amounts);
  const range = low === high ? number.format(low) : `${number.format(low)}–${number.format(high)}`;
  return `${range} ${currency}`;
}

function DuplicateCalculator({ pool }: { pool: CallPool }) {
  const t = useTranslations("starseaCall");
  const label = useQualityLabel();
  const format = useSiteFormatter();
  const uid = useId();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const groups = new Map<number, Set<string>>();
  for (const piece of pool.pieces) {
    if (!piece.duplicateValue) continue;
    groups.set(piece.duplicateValue, (groups.get(piece.duplicateValue) ?? new Set()).add(piece.quality));
  }
  if (groups.size === 0) return null;
  const rows = [...groups].sort((a, b) => b[0] - a[0]).map(([value, qualities]) => ({
    key: String(value),
    value,
    name: `${[...qualities].map(label).join(" / ")} · ${format.number(value)}`,
  }));
  const worth = duplicateYield(
    rows.map((row) => ({ key: row.key, duplicateValue: row.value })),
    counts,
  );
  const change = (key: string, by: number) =>
    setCounts((current) => ({ ...current, [key]: Math.min(MAX_DUPLICATES, Math.max(0, (current[key] ?? 0) + by)) }));
  return (
    <div className="flex flex-col gap-2" aria-labelledby={`${uid}-dup`} role="group">
      <h3 id={`${uid}-dup`} className="font-display text-lead font-extrabold">
        {t("odds.dupTitle")}
      </h3>
      <ul className="flex flex-col gap-1.5">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center justify-between gap-3">
            <span className="min-w-0 font-bold">{row.name}</span>
            <span className="inline-flex flex-none items-center gap-1.5">
              <button
                type="button"
                aria-label={t("odds.dupLess", { group: row.name })}
                disabled={(counts[row.key] ?? 0) <= 0}
                onClick={() => change(row.key, -1)}
                className={roundButtonClasses()}
              >
                <Minus aria-hidden className="size-4" strokeWidth={3} />
              </button>
              <output className="w-9 text-center font-display text-lead font-extrabold tabular-nums">
                {counts[row.key] ?? 0}
              </output>
              <button
                type="button"
                aria-label={t("odds.dupMore", { group: row.name })}
                disabled={(counts[row.key] ?? 0) >= MAX_DUPLICATES}
                onClick={() => change(row.key, 1)}
                className={roundButtonClasses()}
              >
                <Plus aria-hidden className="size-4" strokeWidth={3} />
              </button>
            </span>
          </li>
        ))}
      </ul>
      <p aria-live="polite" className="font-bold tabular-nums">
        {t("odds.dupWorth", { amount: t("amount", { amount: format.number(worth), currency: pool.currency }) })}
      </p>
    </div>
  );
}

export function OddsPanel({ pool }: { pool: CallPool }) {
  const t = useTranslations("starseaCall");
  const locale = useLocale() as Locale;
  const label = useQualityLabel();
  const format = useSiteFormatter();
  const uid = useId();
  const rules = pool.rules;
  const number = new Intl.NumberFormat(HTML_LANG[locale]);
  if (!rules) {
    return (
      <section id="odds" className="panel flex scroll-mt-26 flex-col gap-3" aria-labelledby={`${uid}-title`}>
        <LeafHeading
          id={`${uid}-title`}
          title={pool.payouts.length > 0 ? t("odds.outcomesTitle", { currency: pool.currency }) : t("odds.title")}
          className="mb-0"
        />
        {pool.payouts.length > 0 ? (
          <table className="w-full max-w-sm border-collapse text-small tabular-nums">
            <thead>
              <tr className="text-left text-fine text-muted">
                <th scope="col" className="py-1 pr-3 font-extrabold">
                  {t("odds.amount")}
                </th>
                <th scope="col" className="py-1 pl-3 text-right font-extrabold">
                  {t("odds.rate")}
                </th>
              </tr>
            </thead>
            <tbody>
              {pool.payouts.map((payout, at) => (
                <tr key={at} className="border-t border-line">
                  <th scope="row" className="py-1 pr-3 text-left font-bold">
                    {number.format(payout.amount)}
                  </th>
                  <td className="py-1 pl-3 text-right">{formatRate(payout.chance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-small">{t("noOdds")}</p>
        )}
      </section>
    );
  }
  const tierName = (tier: (typeof rules.tiers)[number]) =>
    tier.qualities ? tier.qualities.map(label).join(" / ") : tier.amounts ? amountLabel(tier.amounts, pool.currency, number) : tier.key;
  const guaranteed = rules.guarantee
    ? rules.tiers.filter((tier) => rules.guarantee?.tiers.includes(tier.key)).map(tierName).join(", ")
    : "";
  const withGuarantee = rules.tiers.some((tier) => tier.overallRate !== undefined);
  const tierDerived = (tier: (typeof rules.tiers)[number]) =>
    tier.status ? tier.status === "derived" : rules.status === "derived";
  const derivedSomewhere =
    rules.tiers.some(tierDerived) ||
    pool.pieces.some((piece) => piece.rateStatus === "derived") ||
    pool.outcomes.some((outcome) => outcome.rateStatus === "derived");
  const date = /checked (\d{4}-\d{2}-\d{2})/.exec(pool.ratesSource ?? "")?.[1];
  const checked = date
    ? new Intl.DateTimeFormat(HTML_LANG[locale], { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`))
    : null;
  const each = expectedYield(pool.outcomes);
  const ten = expectedYieldOf(pool.outcomes, 10);
  const duplicateName = rules.duplicateCurrency ? (pool.kind === "direct" ? pool.currency : rules.duplicateCurrency.name) : null;

  return (
    <section id="odds" className="panel flex scroll-mt-26 flex-col gap-3" aria-labelledby={`${uid}-title`}>
      <LeafHeading id={`${uid}-title`} title={t("odds.title")} className="mb-0" />
      <div className="max-w-2xl overflow-x-auto">
        <table className="w-full border-collapse text-small tabular-nums">
          <thead>
            <tr className="text-left text-fine text-muted">
              <th scope="col" className="py-1 pr-3 font-extrabold">
                {pool.kind === "payout" ? pool.currency : t("odds.tier")}
              </th>
              <th scope="col" className="px-3 py-1 text-right font-extrabold">
                {t("odds.base")}
              </th>
              {withGuarantee && (
                <th scope="col" className="py-1 pl-3 text-right font-extrabold">
                  {t("odds.withGuarantee")}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rules.tiers.map((tier) => (
              <tr key={tier.key} className="border-t border-line">
                <th scope="row" className="py-1.5 pr-3 text-left font-bold">
                  {tierName(tier)}
                </th>
                <td className="px-3 py-1.5 text-right">
                  {formatRate(tier.baseRate)}
                  <RateMark derived={tierDerived(tier)} />
                </td>
                {withGuarantee && (
                  <td className="py-1.5 pl-3 text-right">{tier.overallRate === undefined ? "" : formatRate(tier.overallRate)}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rules.guarantee && guaranteed && (
        <p className="text-small">
          {t(rules.guarantee.unit === "production" ? "odds.guaranteeProduction" : "odds.guaranteeCall", {
            tiers: guaranteed,
            window: rules.guarantee.window,
          })}
        </p>
      )}
      {duplicateName && (
        <p className="text-small">
          {t("odds.duplicates", { name: duplicateName })}
          {rules.duplicateCurrency && !rules.duplicateCurrency.expires ? ` ${t("odds.noExpire")}` : ""}
        </p>
      )}
      {rules.specificPiece && (
        <p className="text-small">
          {t("odds.specific", { quality: label(rules.specificPiece.quality), rate: formatRate(rules.specificPiece.overallRate) })}
          {!rules.specificPiece.individualGuarantee ? ` ${t("odds.noIndividual")}` : ""}
        </p>
      )}
      {pool.outcomes.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <h3 className="font-display text-lead font-extrabold">{t("odds.outcomesTitle", { currency: pool.currency })}</h3>
          <table className="w-full max-w-sm border-collapse text-small tabular-nums">
            <thead>
              <tr className="text-left text-fine text-muted">
                <th scope="col" className="py-1 pr-3 font-extrabold">
                  {t("odds.amount")}
                </th>
                <th scope="col" className="py-1 pl-3 text-right font-extrabold">
                  {t("odds.rate")}
                </th>
              </tr>
            </thead>
            <tbody>
              {pool.outcomes.map((outcome) => (
                <tr key={outcome.amount} className="border-t border-line">
                  <th scope="row" className="py-1 pr-3 text-left font-bold">
                    {number.format(outcome.amount)}
                  </th>
                  <td className="py-1 pl-3 text-right">
                    {formatRate(outcome.dropRate)}
                    <RateMark derived={outcome.rateStatus === "derived"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {each !== null && ten !== null && (
            <p className="text-small">
              {t("odds.expected", {
                currency: pool.currency,
                each: number.format(Math.round(each * 100) / 100),
                ten: number.format(Math.round(ten * 100) / 100),
              })}
            </p>
          )}
        </div>
      )}
      {pool.kind === "direct" && <DuplicateCalculator pool={pool} />}
      {derivedSomewhere && <p className="text-fine text-muted">* {t("odds.derived")}</p>}
      {checked && <p className="text-fine text-muted">{t("odds.source", { date: checked })}</p>}
    </section>
  );
}
