"use client";

import { useId, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Bell, BellOff, ChevronDown, Plus, X } from "lucide-react";
import { useAccount } from "@/app/components/account/account-store";
import { Button, buttonClasses, LeafHeading, TextInput } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { ServerPicker } from "@/app/components/server/ServerPicker";
import { useResetHour } from "@/app/components/server/server-store";
import { countdown, secondsUntilReset } from "@/lib/daily-reset";
import {
  BEFORE_RESET_TASKS,
  dailyEventOn,
  TASK_PAGES,
  WHENEVER_TASKS,
  type BuiltInTask,
  type DailyEvent,
} from "@/lib/daily-tasks";
import type { GameEvent } from "@/lib/game-events";
import {
  addCustomTask,
  customId,
  doneToday,
  MAX_CUSTOM,
  MAX_TASK_LENGTH,
  removeCustomTask,
  toggleTask,
  useDaily,
} from "./daily-store";
import { setLaterClosed, useLaterClosed } from "./later-group-store";
import { TickBox } from "./TickBox";
import { useResetReminders } from "./use-reset-reminders";

function subscribeSecond(onChange: () => void): () => void {
  const timer = window.setInterval(onChange, 1000);
  return () => window.clearInterval(timer);
}

const currentSecond = () => Math.floor(Date.now() / 1000);
const serverNull = () => null;

function Ring({ done, total, className = "size-20" }: { done: number; total: number; className?: string }) {
  const radius = 34;
  const length = 2 * Math.PI * radius;
  const share = total === 0 ? 0 : done / total;
  return (
    <svg viewBox="0 0 80 80" className={cn("flex-none -rotate-90", className)} aria-hidden>
      <circle cx="40" cy="40" r={radius} fill="none" strokeWidth="9" className="stroke-panel-edge" />
      <circle
        cx="40"
        cy="40"
        r={radius}
        fill="none"
        strokeWidth="9"
        strokeLinecap="round"
        strokeDasharray={length}
        strokeDashoffset={length * (1 - share)}
        className="stroke-action transition-[stroke-dashoffset] duration-300"
      />
    </svg>
  );
}

function Task({
  label,
  hint,
  hintHref,
  done,
  onToggle,
  onRemove,
  removeLabel,
}: {
  label: string;
  hint?: string;
  hintHref?: string;
  done: boolean;
  onToggle: () => void;
  onRemove?: () => void;
  removeLabel?: string;
}) {
  return (
    <li className="flex items-stretch gap-1.5">
      <div
        className={cn(
          "relative min-h-14 min-w-0 flex-1 rounded-ctl border-2 px-3 py-2 transition-colors duration-150",
          done ? "border-action-press bg-action/25" : "border-line bg-paper hover:border-line-strong",
        )}
      >
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          onClick={onToggle}
          className="flex min-h-11 w-full cursor-pointer items-center gap-3 text-left after:absolute after:inset-0 after:content-['']"
        >
          <TickBox done={done} />
          <span className={cn("min-w-0 font-bold", done && "text-muted line-through")}>{label}</span>
        </button>
        {hint &&
          (hintHref ? (
            <Link
              href={hintHref}
              className="link relative z-lift -mt-1.5 -mb-3.5 ms-10 inline-flex min-h-11 items-center text-fine text-muted"
            >
              {hint}
            </Link>
          ) : (
            <p className="ms-10 -mt-1 text-fine text-muted">{hint}</p>
          ))}
      </div>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel}
          title={removeLabel}
          className="flex w-10 flex-none cursor-pointer items-center justify-center rounded-ctl border-2 border-line bg-chip text-muted hover:border-line-strong hover:text-ink"
        >
          <X className="size-4" strokeWidth={2.6} aria-hidden />
        </button>
      )}
    </li>
  );
}

function BuiltIn({ id, event, done }: { id: BuiltInTask; event: DailyEvent | null; done: readonly string[] }) {
  const t = useTranslations("daily");
  const shared = { done: done.includes(id), onToggle: () => toggleTask(id, Date.now()) };
  if (id === "event") {
    if (!event) return null;
    const label = t("tasks.event.title", { event: t(`eventNames.${event.id}`) });
    return <Task label={label} hint={t("howItWorks")} hintHref={event.href} {...shared} />;
  }
  const hint = id === "farm" || id === "restock" ? t("howItWorks") : t(`tasks.${id}.hint`);
  return <Task label={t(`tasks.${id}.title`)} hint={hint} hintHref={TASK_PAGES[id]} {...shared} />;
}

function LaterGroup({ count, children }: { count: string; children: ReactNode }) {
  const t = useTranslations("daily");
  const closed = useLaterClosed();
  const id = useId();
  return (
    <section className="mt-6">
      <div className="flex items-center gap-2.5">
        <h2 className="min-w-0 text-headline text-ink">
          <button
            type="button"
            aria-expanded={!closed}
            aria-controls={id}
            onClick={() => setLaterClosed(!closed)}
            className="flex min-h-11 cursor-pointer items-center gap-2 text-left"
          >
            {t("groups.whenever")}
            <ChevronDown
              aria-hidden
              className={cn("size-5 flex-none transition-transform duration-150", closed && "-rotate-90")}
              strokeWidth={2.4}
            />
          </button>
        </h2>
        <span className="text-small font-bold text-muted tabular-nums">{count}</span>
      </div>
      <div id={id} hidden={closed}>
        <p className="mb-2 text-small text-muted">{t("groups.wheneverLead")}</p>
        {children}
      </div>
    </section>
  );
}

function ResetAlerts() {
  const t = useTranslations("daily");
  const { status, busy, turnOn, turnOff } = useResetReminders();

  if (status === null) return null;

  return (
    <div className="rounded-ctl bg-note px-3.5 py-3">
      <p className="font-display text-lead font-extrabold">{t("alertsTitle")}</p>
      <p className="mt-0.5 text-small">{t(`alerts.${status}`)}</p>
      {status === "off" && (
        <Button className="mt-2.5" disabled={busy} onClick={turnOn}>
          <Bell className="mr-1.5 size-4" strokeWidth={2.6} aria-hidden />
          {t("alertsOn")}
        </Button>
      )}
      {status === "on" && (
        <Button
          variant="secondary"
          className="mt-2.5"
          disabled={busy}
          onClick={turnOff}
        >
          <BellOff className="mr-1.5 size-4" strokeWidth={2.6} aria-hidden />
          {t("alertsOff")}
        </Button>
      )}
    </div>
  );
}

export function DailyTracker({ events = [], serverNow = 0 }: { events?: readonly GameEvent[]; serverNow?: number }) {
  const t = useTranslations("daily");
  const account = useAccount({ eager: true });
  const signedIn = account.status === "signedIn";
  const state = useDaily();
  const second = useSyncExternalStore(subscribeSecond, currentSecond, serverNull);
  const [draft, setDraft] = useState("");

  const now = (second ?? 0) * 1000;
  const ready = second !== null;
  const resetHour = useResetHour();
  const done = ready ? doneToday(state, now, resetHour) : [];
  const custom = signedIn ? state.custom : [];
  const event = dailyEventOn(events, ready ? now : serverNow);
  const ids = BEFORE_RESET_TASKS.filter((id) => id !== "event" || event !== null);
  const finished = ids.filter((id) => done.includes(id)).length;
  const later = WHENEVER_TASKS.filter((id) => done.includes(id)).length;

  const add = (event: FormEvent) => {
    event.preventDefault();
    addCustomTask(draft);
    setDraft("");
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0">
        <div className="sticky top-[calc(var(--spacing-header)+0.5rem)] z-bar mb-2 flex min-h-14 items-center gap-3 rounded-ctl border-2 border-line-strong bg-paper py-1.5 pr-4 pl-1.5 shadow-[0_3px_0_var(--edge)] lg:hidden">
          <Ring done={finished} total={ids.length} className="size-10" />
          <p className="min-w-0 flex-1 leading-tight">
            <span className="block font-display font-extrabold tabular-nums">
              {finished === ids.length && ready ? t("allDone") : `${t("progress")} ${ready ? `${finished}/${ids.length}` : "–"}`}
            </span>
            <span className="block text-fine text-muted tabular-nums">
              {t("resetsIn")} {ready ? countdown(secondsUntilReset(now, resetHour)) : "--:--:--"}
            </span>
          </p>
        </div>
        <section>
          <LeafHeading as="h2" title={t("groups.beforeReset")} tone="action" className="mb-1" />
          <p className="mb-2 text-small text-muted">{t("groups.beforeResetLead")}</p>
          <ul className="flex flex-col gap-1.5">
            {ids.map((id) => (
              <BuiltIn key={id} id={id} event={event} done={done} />
            ))}
          </ul>
        </section>

        <LaterGroup count={ready ? t("groups.count", { done: later, total: WHENEVER_TASKS.length }) : ""}>
          <ul className="flex flex-col gap-1.5">
            {WHENEVER_TASKS.map((id) => (
              <BuiltIn key={id} id={id} event={null} done={done} />
            ))}
          </ul>
        </LaterGroup>

        <div className="mt-6">
          <LeafHeading as="h2" title={t("yoursTitle")} tone="action" className="mb-1" />
          {custom.length > 0 && (
            <ul className="mt-2 flex flex-col gap-1.5">
              {custom.map((task) => (
                <Task
                  key={task}
                  label={task}
                  done={done.includes(customId(task))}
                  onToggle={() => toggleTask(customId(task), Date.now())}
                  onRemove={() => removeCustomTask(task)}
                  removeLabel={t("remove", { task })}
                />
              ))}
            </ul>
          )}
          {signedIn ? (
            custom.length >= MAX_CUSTOM ? (
              <p className="mt-1 text-small text-muted">{t("yoursFull", { count: MAX_CUSTOM })}</p>
            ) : (
              <form onSubmit={add} className="mt-2 flex gap-2">
                <TextInput
                  value={draft}
                  maxLength={MAX_TASK_LENGTH}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder={t("yoursPlaceholder")}
                  aria-label={t("yoursTitle")}
                />
                <Button type="submit" disabled={!draft.trim()}>
                  <Plus className="mr-1 size-4" strokeWidth={3} aria-hidden />
                  {t("add")}
                </Button>
              </form>
            )
          ) : (
            <p className="mt-1 text-small">
              {t("yoursSignIn")}{" "}
              <Link href="/account" className="link">
                {t("signIn")}
              </Link>
            </p>
          )}
        </div>
      </div>

      <aside className="flex flex-col gap-3">
        <div className="panel flex items-center gap-4">
          <div className="relative max-lg:hidden">
            <Ring done={finished} total={ids.length} />
            <span className="absolute inset-0 flex items-center justify-center font-display text-subhead font-extrabold tabular-nums">
              {ready ? `${finished}/${ids.length}` : "–"}
            </span>
          </div>
          <div className="min-w-0">
            <div className="max-lg:hidden">
              <p className="font-display text-lead font-extrabold">
                {finished === ids.length && ready ? t("allDone") : t("progress")}
              </p>
              <p className="text-fine text-muted">{t("resetsIn")}</p>
              <p role="timer" className="font-display text-headline font-extrabold tabular-nums">
                {ready ? countdown(secondsUntilReset(now, resetHour)) : "--:--:--"}
              </p>
            </div>
            <ServerPicker className="flex items-center lg:mt-1.5" />
          </div>
        </div>
        {signedIn ? (
          <ResetAlerts />
        ) : (
          <div className="rounded-ctl bg-note px-3.5 py-3">
            <p className="font-display text-lead font-extrabold">{t("alertsTitle")}</p>
            <p className="mt-0.5 text-small">{t("alertsSignIn")}</p>
            <Link href="/account" className={cn(buttonClasses(), "mt-2.5")}>
              {t("signIn")}
            </Link>
          </div>
        )}
        <p className="text-fine text-muted">{signedIn ? t("savedAccount") : t("savedBrowser")}</p>
      </aside>
    </div>
  );
}
