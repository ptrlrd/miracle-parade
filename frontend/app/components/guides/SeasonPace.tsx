"use client";

import { useId, type ReactNode } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useMinute } from "@/app/components/calendar/minute-clock";
import { doneToday, useDaily } from "@/app/components/daily/daily-store";
import { TickBox } from "@/app/components/daily/TickBox";
import { useServer } from "@/app/components/server/server-store";
import { QuantityStepper } from "@/app/components/tools/calculator-parts";
import { buttonClasses } from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { resetHourUtc } from "@/lib/daily-reset";
import {
  earningDays,
  FOOTPRINTS_TASK,
  MOST_A_DAY,
  MOST_HELD,
  NO_CHOICES,
  perDayOf,
  seasonPace,
  topStage,
  withPass,
  type KeepsakeTrack,
  type PaceChoices,
  type PaceResult,
} from "@/lib/season-pace";
import { usePace, writePace } from "./season-pace-store";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <span className="min-w-0 font-bold break-words">{label}</span>
      {children}
    </div>
  );
}

function Answer({ result, lang }: { result: PaceResult | null; lang: string }) {
  const t = useTranslations("seasonPace");
  const format = useFormatter();
  if (!result) return <p className="font-bold">{t("empty")}</p>;
  if (result.kind === "done") return <p className="font-bold">{t("done")}</p>;
  const detail = t("detail", {
    need: format.number(result.need),
    earn: format.number(result.earn),
    days: result.days,
  });
  if (result.kind === "finish") {
    return (
      <>
        <p className="font-bold">{t("finish", { spare: format.number(result.spare) })}</p>
        <p className="mt-1 text-small">{detail}</p>
      </>
    );
  }
  const names = new Intl.ListFormat(lang, { style: "long", type: "conjunction" }).format(result.still);
  return (
    <>
      <p className="font-bold">{t("short", { short: format.number(result.short) })}</p>
      <p className="mt-1 text-small">
        {detail} {result.still.length > 0 ? t("still", { names }) : t("pick")}
      </p>
    </>
  );
}

export function SeasonPace({
  tracks,
  passLabel,
  daily,
  ending,
  className,
}: {
  tracks: KeepsakeTrack[];
  passLabel: string;
  daily: number;
  ending: { at: number; over: boolean };
  className?: string;
}) {
  const t = useTranslations("seasonPace");
  const lang = HTML_LANG[useLocale() as Locale];
  const title = useId();
  const server = useServer();
  const minute = useMinute();
  const ticks = useDaily();
  const saved = usePace();
  const choices = saved ?? NO_CHOICES;
  const now = minute === null ? null : minute * 60_000;
  if (now === null ? ending.over : now > ending.at) return null;

  const resetHour = resetHourUtc(server);
  const ticked = now !== null && doneToday(ticks, now, resetHour).includes(FOOTPRINTS_TASK);
  const days = now === null ? null : earningDays(ending.at, now, resetHour, ticked);
  const result = saved && days !== null ? seasonPace(tracks, choices, daily, days) : null;
  const change = (next: Partial<PaceChoices>) => writePace({ ...choices, ...next });

  return (
    <section
      aria-labelledby={title}
      className={cn("max-w-[35rem] rounded-ctl border-2 border-line bg-paper p-3 sm:p-4", className)}
    >
      <h2 id={title} className="text-lead leading-snug font-extrabold">
        {t("title")}
      </h2>
      <p className="mt-3 text-fine font-bold text-muted">{t("stages")}</p>
      {tracks.map((track) => (
        <Row key={track.id} label={track.name}>
          <QuantityStepper
            touch
            min={0}
            max={topStage(track, choices.pass)}
            value={Math.min(topStage(track, choices.pass), choices.reached[track.id] ?? 0)}
            onChange={(stage) => change({ reached: { ...choices.reached, [track.id]: stage } })}
            labels={{
              less: t("stageLess", { name: track.name }),
              more: t("stageMore", { name: track.name }),
              amount: t("stageOf", { name: track.name }),
            }}
          />
        </Row>
      ))}
      <button
        type="button"
        role="switch"
        aria-checked={choices.pass}
        onClick={() => writePace(withPass(choices, tracks, !choices.pass))}
        className="mt-2 flex min-h-11 w-full cursor-pointer items-center gap-2.5 text-start font-bold"
      >
        <TickBox done={choices.pass} />
        <span className="min-w-0 break-words">{passLabel}</span>
      </button>
      <Row label={t("have")}>
        <QuantityStepper
          touch
          min={0}
          max={MOST_HELD}
          value={choices.have}
          onChange={(have) => change({ have })}
          labels={{ less: t("haveLess"), more: t("haveMore"), amount: t("have") }}
        />
      </Row>
      <Row label={t("perDay")}>
        <QuantityStepper
          touch
          min={0}
          max={MOST_A_DAY}
          value={perDayOf(choices, daily)}
          onChange={(perDay) => change({ perDay })}
          labels={{ less: t("perDayLess"), more: t("perDayMore"), amount: t("perDay") }}
        />
      </Row>
      <div aria-live="polite" className="mt-3 rounded-ctl bg-note px-3.5 py-2.5">
        <Answer result={result} lang={lang} />
      </div>
      {saved && (
        <button
          type="button"
          onClick={() => writePace(null)}
          className={cn(buttonClasses({ variant: "secondary", size: "compact" }), "mt-3")}
        >
          {t("startOver")}
        </button>
      )}
    </section>
  );
}
