"use client";

import { useId, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { ROUND } from "@/app/components/browse/Stepper";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { depositsNeeded, MOST_NEEDED, readNeed, type Deposit } from "@/lib/ore-yield";

const FIRST_NEED = "10";
const CALCULATOR = "ore-calculator";

export function OreCalculator({ deposits }: { deposits: readonly Deposit[] }) {
  const t = useTranslations("oreCalculator");
  const format = useSiteFormatter();
  const id = useId();
  const [text, setText] = useState(FIRST_NEED);
  const { need } = readNeed(text);
  const step = (by: number) => setText(String(Math.min(MOST_NEEDED, Math.max(1, (need ?? 0) + by))));
  return (
    <>
      <noscript>
        <style>{`#${CALCULATOR}{display:none}`}</style>
      </noscript>
      <div id={CALCULATOR} className="mt-5 max-w-[35rem] rounded-callout bg-ground-deep p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <label htmlFor={id} className="font-extrabold">
            {t("label")}
          </label>
          <span className="inline-flex items-center gap-1">
            <button type="button" aria-label={t("fewer")} disabled={(need ?? 0) <= 1} onClick={() => step(-1)} className={ROUND}>
              <Minus aria-hidden className="size-4" strokeWidth={3} />
            </button>
            <input
              id={id}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              enterKeyHint="done"
              aria-invalid={need === null}
              value={text}
              onFocus={(event) => event.target.select()}
              onChange={(event) => setText(readNeed(event.target.value).text)}
              className="h-11 w-14 min-w-0 rounded-ctl border border-line-strong bg-paper px-1 text-center text-base font-extrabold text-ink tabular-nums"
            />
            <button type="button" aria-label={t("more")} disabled={need === MOST_NEEDED} onClick={() => step(1)} className={ROUND}>
              <Plus aria-hidden className="size-4" strokeWidth={3} />
            </button>
          </span>
        </div>
        <div role="status" className="mt-3">
          {need === null ? (
            <p className="font-bold">{t("invalid")}</p>
          ) : (
            <ul>
              {deposits.map((deposit) => (
                <li
                  key={deposit.key}
                  className="flex items-center justify-between gap-3 border-b border-line-strong py-1.5 last:border-b-0"
                >
                  <span className="min-w-0 [overflow-wrap:anywhere]">{deposit.name}</span>
                  <span className="flex-none font-extrabold tabular-nums">
                    {t("about", { count: format.number(depositsNeeded(need, deposit)) })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="mt-3 text-small text-muted">{t("average")}</p>
      </div>
    </>
  );
}
