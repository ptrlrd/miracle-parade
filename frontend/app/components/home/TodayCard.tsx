"use client";

import { useId, useMemo, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { HOME_CARDS, saveHomeCard, useHomeCard, type HomeCard } from "@/app/components/tools/market-store";
import { IconTile } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { entityHref } from "@/lib/entity-links";
import { ConditionControls, usePlanetConditions } from "./conditions";
import { useMarketToday } from "./market-data";
import MarketToday from "./MarketToday";
import { usePhoneLayout } from "./phone-layout";
import { CARD_ROW, conditionIndex, outNow, type TodayCardData } from "./today";

export default function TodayCard({ entries, counts }: TodayCardData) {
  const hs = useTranslations("home");
  const hi = useTranslations("homeIntro");
  const uid = useId();
  const saved = useHomeCard();
  const phone = usePhoneLayout();
  const market = useMarketToday(!phone);
  const card: HomeCard = saved;
  const choose = (option: HomeCard) => saveHomeCard(option);
  const titles = { today: hs("todayTitle"), market: hs("marketTitle") };
  const state = usePlanetConditions();
  const { conditions } = state;
  const out = useMemo(() => (conditions ? outNow(entries, conditions) : []), [entries, conditions]);
  const ready = conditions !== null;
  const total = conditions ? counts[conditionIndex(conditions)] : 0;
  const collapsible = total > CARD_ROW;
  const shown = collapsible ? out.slice(0, CARD_ROW - 1) : out;
  const more = total - shown.length;

  return (
    <aside
      aria-labelledby={`${uid}-${card}`}
      className="on-sheet min-w-0 rounded-[1.5rem] border-4 border-sheet-border bg-sheet p-3.5 shadow-[0_8px_0_var(--edge)] sm:rounded-[1.75rem] sm:border-[5px] sm:p-[1.125rem]"
    >
      <fieldset className="grid min-w-0 grid-cols-2 gap-1 rounded-[1.125rem] border-2 border-line bg-chip p-1">
        <legend className="sr-only">{hs("cardSwitch")}</legend>
        {HOME_CARDS.map((option) => (
          <label
            key={option}
            className={cn(
              "flex min-h-10 cursor-pointer items-center justify-center rounded-[0.75rem] px-2 py-1 text-center font-display text-small leading-[1.15] font-extrabold text-ink transition-colors duration-150",
              "has-[:checked]:bg-action has-[:checked]:text-action-ink",
              "has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
            )}
          >
            <input
              type="radio"
              name={`${uid}-card`}
              value={option}
              checked={card === option}
              autoComplete="off"
              onChange={() => choose(option)}
              className="sr-only"
            />
            {titles[option]}
          </label>
        ))}
      </fieldset>

      <div className="mt-2.5 min-w-0">
        <h2 id={`${uid}-${card}`} className="sr-only">
          {titles[card]}
        </h2>
        {card === "market" ? (
          <MarketToday market={market} />
        ) : (
          <>
            <p className="mt-1 text-fine text-muted">{hs("todayLead")}</p>

            <ConditionControls state={state} />

            <div aria-live="polite" aria-busy={!ready} className="mt-1 min-h-[5.5rem]">
              {!ready ? (
                <p className="text-fine text-muted">
                  {hi.rich("todayPending", {
                    link: (chunks: ReactNode) => (
                      <Link href="/tools/catch-now" className="link">
                        {chunks}
                      </Link>
                    ),
                  })}
                </p>
              ) : total === 0 ? (
                <p className="text-small">{hs("noneAvailable")}</p>
              ) : (
                <>
                  <p className="sr-only">{hs("outCount", { count: total })}</p>
                  <ul className="grid grid-cols-5 gap-1.5 sm:gap-2">
                    {shown.map(({ entry, places }) => (
                      <li key={entry.art.id} className="min-w-0">
                        <Link
                          href={entityHref(entry)}
                          title={places.join(", ")}
                          className="group/out block rounded-ctl text-center text-micro leading-[1.15] text-ink"
                        >
                          <IconTile entity={entry.art} size="fill" className="mb-1" />
                          <span className="line-clamp-2 break-words group-hover/out:underline">
                            {entry.name}
                          </span>
                        </Link>
                      </li>
                    ))}
                    {collapsible && (
                      <li className="min-w-0">
                        <Link
                          href="/tools/catch-now"
                          className="block w-full rounded-ctl text-center text-micro leading-[1.15] text-ink"
                        >
                          <span className="mb-1 flex aspect-square w-full items-center justify-center rounded-ctl border-[3px] border-action-press/40 bg-action font-display text-subhead font-extrabold text-action-ink tabular-nums">
                            +{more}
                          </span>
                          {hs("seeAll")}
                        </Link>
                      </li>
                    )}
                  </ul>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
