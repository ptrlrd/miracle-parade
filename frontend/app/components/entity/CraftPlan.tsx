"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { CookListButton } from "@/app/components/browse/CookListButton";
import { setServings, useCookList } from "@/app/components/browse/cook-list-store";
import { Stepper } from "@/app/components/browse/Stepper";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Link } from "@/i18n/navigation";
import { MAX_SERVINGS } from "@/lib/cook-list";
import { shortKey } from "@/lib/profit";

const LIST_HREF = "/recipes";

export interface CraftPlanRow {
  key: string;
  name: ReactNode;
  from: ReactNode;
  qty: number;
}

export function CraftPlan({
  recipe,
  name,
  rows,
  worth,
  worthLabel,
  currency,
}: {
  recipe: string;
  name: string;
  rows: readonly CraftPlanRow[];
  worth: number | null;
  worthLabel: string;
  currency: string;
}) {
  const t = useTranslations("craftPlan");
  const format = useSiteFormatter();
  const { picks, saving } = useCookList();
  const [chosen, setChosen] = useState(1);
  const [full, setFull] = useState(false);
  const [over, setOver] = useState(false);
  const key = shortKey(recipe);
  const picked = Object.hasOwn(picks, key);
  const count = picked ? picks[key].servings : chosen;
  const change = (next: number) => {
    setChosen(next);
    if (picked) setServings(key, next);
  };
  return (
    <div className="max-w-[35rem]">
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="font-extrabold">{t("howMany")}</span>
        <Stepper name={name} value={count} onChange={change} onOver={setOver} />
        <CookListButton id={recipe} name={name} servings={count} onFull={() => setFull(true)} compact className="px-3" />
      </div>
      <div role="status" className="text-small">
        {over && <p className="mb-2 font-bold">{t("most", { count: MAX_SERVINGS })}</p>}
        {picked && (
          <p>
            <Link href={LIST_HREF} className="link inline-flex min-h-11 items-center font-extrabold">
              {t("seeList")}
            </Link>
          </p>
        )}
        {full && !picked && <p className="mb-2 font-bold">{t("full")}</p>}
        {picked && !saving && <p className="mb-2 font-bold">{t("notSaved")}</p>}
      </div>
      <ul>
        {rows.map((row) => (
          <li key={row.key} className="border-b border-line py-1.5 first:pt-0 last:border-b-0">
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 font-semibold">{row.name}</span>
              <span className="font-extrabold tabular-nums">×{format.number(row.qty * count)}</span>
            </div>
            {row.from && <p className="prose-links pb-1 text-small text-muted">{row.from}</p>}
          </li>
        ))}
      </ul>
      {worth !== null && (
        <p className="mt-2.5 text-small">
          <span className="font-extrabold">{worthLabel}:</span> {format.number(worth * count)} {currency}
        </p>
      )}
    </div>
  );
}
