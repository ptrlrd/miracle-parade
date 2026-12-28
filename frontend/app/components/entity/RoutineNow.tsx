"use client";

import { useTranslations } from "next-intl";
import { useMinute } from "@/app/components/calendar/minute-clock";
import { ServerPicker } from "@/app/components/server/ServerPicker";
import { useServer } from "@/app/components/server/server-store";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { routineAt, type Habit } from "@/lib/routine-now";
import { serverMoment, serverTimeText } from "@/lib/server-clock";

const MINUTE_MS = 60_000;

export function RoutineNow({ habits, spoken }: { habits: readonly Habit[]; spoken: Locale }) {
  const t = useTranslations("detail.routineNow");
  const server = useServer();
  const minute = useMinute();
  const now = minute === null ? null : minute * MINUTE_MS;
  const moment = now === null ? null : routineAt(habits, serverMoment(now, server).hour);
  return (
    <div className="mb-3 flex flex-col gap-x-6 gap-y-2 sm:flex-row sm:items-start sm:justify-between">
      <p className="min-h-[3lh] min-w-0 max-w-measure text-small font-bold sm:min-h-[2lh]">
        {now !== null &&
          moment &&
          t(moment.set ? "likely" : "usual", {
            time: serverTimeText(now, server, HTML_LANG[spoken]),
            activities: moment.activities.join(", "),
          })}
      </p>
      <ServerPicker className={cn("flex flex-none items-center", now === null && "invisible")} />
    </div>
  );
}
