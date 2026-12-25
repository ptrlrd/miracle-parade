"use client";

import { useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";
import { useAccount } from "@/app/components/account/account-store";
import { SwapContext } from "@/app/components/browse/swap-context";
import { subscribeSecond } from "@/app/components/calendar/minute-clock";
import { ticksOn, toggleTask, useDaily } from "@/app/components/daily/daily-store";
import type { GiftTasteLabels } from "@/app/components/entity/GiftTastes";
import { useFoundMap } from "@/app/components/found/found-store";
import { HashSettle } from "@/app/components/neighbors/HashSettle";
import { ServerPicker } from "@/app/components/server/ServerPicker";
import { useResetHour } from "@/app/components/server/server-store";
import { Button, Segmented } from "@/app/components/ui";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { countdown, gameDay, secondsUntilReset } from "@/lib/daily-reset";
import { giftGroups, giftOrder, giftProgress, giftTickId, type PlanNeighbor } from "@/lib/gift-plan";
import { GiftCard } from "./GiftCard";
import { openInPlace, takePress } from "./plan-nav";

export interface GiftPlanLabels {
  tastes: GiftTasteLabels;
  noGifts: string;
  resetsIn: string;
  signIn: string;
}

const NO_TICKS: readonly string[] = [];
const serverNull = () => null;

function useGameDay(resetHour: number): string | null {
  return useSyncExternalStore(subscribeSecond, () => gameDay(Date.now(), resetHour), serverNull);
}

function ResetCountdown({ label, resetHour }: { label: string; resetHour: number }) {
  const left = useSyncExternalStore(subscribeSecond, () => secondsUntilReset(Date.now(), resetHour), serverNull);
  return (
    <span className="tabular-nums">
      {label} {left === null ? "--:--:--" : countdown(left)}
    </span>
  );
}

function BackLink() {
  const t = useTranslations("giftPlan");
  return (
    <Link href="/neighbors" onClick={openInPlace} className="link inline-flex min-h-11 items-center gap-1.5 self-start font-bold">
      <ArrowLeft aria-hidden className="size-4 flex-none" strokeWidth={2.4} />
      {t("back")}
    </Link>
  );
}

function PlanTitle() {
  const t = useTranslations("giftPlan");
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (takePress()) title.current?.focus({ preventScroll: true });
  }, []);
  return (
    <h2 ref={title} tabIndex={-1} className="font-display text-headline font-extrabold">
      {t("title")}
    </h2>
  );
}

function LoadFailed() {
  const t = useTranslations("giftPlan");
  const browse = useTranslations("browse");
  const router = useRouter();
  const [trying, startTrying] = useTransition();
  return (
    <div role="alert" className="panel flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="min-w-0 flex-1 basis-56 font-bold">{t("failed")}</p>
      <Button variant="secondary" size="compact" disabled={trying} onClick={() => startTrying(() => router.refresh())}>
        {browse("tryAgain")}
      </Button>
    </div>
  );
}

function Notes({ note, signIn, className }: { note: "noneFound" | "signedOut" | null; signIn: string; className: string }) {
  const t = useTranslations("giftPlan");
  return (
    <div className={cn("flex-col gap-3 text-small", className)}>
      <p className="max-w-measure">{t("rule")}</p>
      {note && (
        <p className="max-w-measure rounded-ctl bg-note px-3.5 py-2">
          {t(note)}{" "}
          {note === "signedOut" && (
            <Link href="/account" className="link inline-flex min-h-11 items-center font-bold">
              {signIn}
            </Link>
          )}
        </p>
      )}
    </div>
  );
}

export function GiftPlan({ neighbors, labels }: { neighbors: PlanNeighbor[] | null; labels: GiftPlanLabels }) {
  return (
    <div className="flex flex-col gap-3">
      <BackLink />
      {neighbors ? (
        <PlanList neighbors={neighbors} labels={labels} />
      ) : (
        <>
          <PlanTitle />
          <LoadFailed />
        </>
      )}
    </div>
  );
}

function PlanList({ neighbors, labels }: { neighbors: PlanNeighbor[]; labels: GiftPlanLabels }) {
  const t = useTranslations("giftPlan");
  const browse = useTranslations("browse");
  const listed = useContext(SwapContext);
  const account = useAccount({ eager: true }).status;
  const foundMap = useFoundMap();
  const daily = useDaily();
  const resetHour = useResetHour();
  const day = useGameDay(resetHour);
  const done = day === null ? NO_TICKS : ticksOn(daily, day);

  const [doneAtOpen, setDoneAtOpen] = useState<readonly string[] | null>(null);
  if (day !== null && doneAtOpen === null) setDoneAtOpen(done);

  const isFound = (id: string) => id in foundMap;
  const signedIn = account === "signedIn";
  const foundCount = account === "signedOut" ? 0 : neighbors.filter(({ id }) => isFound(id)).length;
  const split = foundCount > 0;
  const onlyFound = split && Boolean(listed?.onlyFound);

  const ordered = useMemo(() => {
    const byId = new Map(neighbors.map((neighbor) => [neighbor.id, neighbor]));
    const shown = listed ? listed.ids.flatMap((id) => byId.get(id) ?? []) : neighbors;
    return giftOrder(shown, doneAtOpen ?? NO_TICKS);
  }, [neighbors, listed, doneAtOpen]);
  const groups = giftGroups(ordered, isFound, { split, onlyFound });
  const progress = giftProgress(neighbors, done, split ? isFound : null);
  const note = account === "signedOut" ? "signedOut" : signedIn && !split ? "noneFound" : null;

  return (
    <>
      <HashSettle />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <PlanTitle />
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-small">
          <span role="status" className="font-bold tabular-nums">
            {progress.all
              ? t("allDone")
              : progress.total === null
                ? t("progressOpen", { done: progress.done })
                : t("progress", { done: progress.done, total: progress.total })}
          </span>
          <ResetCountdown label={labels.resetsIn} resetHour={resetHour} />
        </p>
        <ServerPicker className="flex items-center" />
        {signedIn && split && foundCount < neighbors.length && listed && (
          <Segmented<"everyone" | "found">
            legend={t("show")}
            value={onlyFound ? "found" : "everyone"}
            onChange={(value) => listed.setOnlyFound(value === "found")}
            options={[
              { value: "everyone", label: `${t("everyone")} ${neighbors.length}` },
              { value: "found", label: `${t("found")} ${foundCount}` },
            ]}
            className="max-sm:w-full xl:ms-auto"
          />
        )}
      </div>
      <Notes note={note} signIn={labels.signIn} className="hidden sm:flex" />
      {groups.length === 0 && (
        <div className="panel flex flex-col items-start gap-3 py-6">
          <p className="font-bold">{browse("emptyTitle")}</p>
          <Button variant="secondary" size="compact" onClick={listed?.clearQuery}>
            {browse("clearSearch")}
          </Button>
        </div>
      )}
      {groups.map((group) => (
        <section key={group.key} className="flex flex-col gap-2.5">
          {group.key !== "everyone" && (
            <h3 className="flex items-baseline gap-2 text-subhead">
              {t(group.key)}
              <span className="text-small font-bold text-muted tabular-nums">{group.neighbors.length}</span>
            </h3>
          )}
          <ul className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
            {group.neighbors.map((neighbor) => (
              <GiftCard
                key={neighbor.id}
                neighbor={neighbor}
                gifted={done.includes(giftTickId(neighbor.id))}
                onToggle={() => toggleTask(giftTickId(neighbor.id), Date.now())}
                offerFound={signedIn && !isFound(neighbor.id)}
                underGroup={group.key !== "everyone"}
                tasteLabels={labels.tastes}
                noGifts={labels.noGifts}
              />
            ))}
          </ul>
        </section>
      ))}
      <Notes note={note} signIn={labels.signIn} className="flex sm:hidden" />
    </>
  );
}
