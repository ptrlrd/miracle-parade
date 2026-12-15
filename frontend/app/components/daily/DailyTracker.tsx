"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Bell, BellOff, Check, Plus, X } from "lucide-react";
import { useAccount } from "@/app/components/account/account-store";
import { Button, buttonClasses, LeafHeading, TextInput } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { ServerPicker } from "@/app/components/server/ServerPicker";
import { useResetHour } from "@/app/components/server/server-store";
import { countdown, secondsUntilReset } from "@/lib/daily-reset";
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
import { disablePush, enablePush, pushStatus, type PushStatus } from "./push";

export const DEFAULT_TASKS = [
  "water",
  "glenn",
  "diy",
  "stardash",
  "neighbors",
  "mors",
  "footprints",
  "pass",
  "market",
] as const;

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
  done,
  onToggle,
  onRemove,
  removeLabel,
}: {
  label: string;
  hint?: string;
  done: boolean;
  onToggle: () => void;
  onRemove?: () => void;
  removeLabel?: string;
}) {
  return (
    <li className="flex items-stretch gap-1.5">
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        onClick={onToggle}
        className={cn(
          "flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-ctl border-2 px-3 py-2 text-left transition-colors duration-150",
          done ? "border-action-press bg-action/25" : "border-line bg-paper hover:border-line-strong",
        )}
      >
        <span
          className={cn(
            "flex size-7 flex-none items-center justify-center rounded-full border-2",
            done ? "border-action-press bg-action text-action-ink" : "border-line-strong bg-paper",
          )}
        >
          {done && <Check className="size-4" strokeWidth={3.2} aria-hidden />}
        </span>
        <span className="min-w-0">
          <span className={cn("block font-bold", done && "text-muted line-through")}>{label}</span>
          {hint && <span className="block text-fine text-muted">{hint}</span>}
        </span>
      </button>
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

function ResetAlerts() {
  const t = useTranslations("daily");
  const locale = useLocale();
  const resetHour = useResetHour();
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void pushStatus().then((next) => {
      if (alive) setStatus(next);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (status !== "on") return;
    void enablePush(locale, resetHour).catch(() => undefined);
  }, [status, locale, resetHour]);

  if (status === null) return null;
  const change = (action: () => Promise<PushStatus>) => {
    setBusy(true);
    void action()
      .then(setStatus)
      .catch(() => setStatus("unavailable"))
      .finally(() => setBusy(false));
  };

  return (
    <div className="rounded-ctl bg-note px-3.5 py-3">
      <p className="font-display text-lead font-extrabold">{t("alertsTitle")}</p>
      <p className="mt-0.5 text-small">{t(`alerts.${status}`)}</p>
      {status === "off" && (
        <Button className="mt-2.5" disabled={busy} onClick={() => change(() => enablePush(locale, resetHour))}>
          <Bell className="mr-1.5 size-4" strokeWidth={2.6} aria-hidden />
          {t("alertsOn")}
        </Button>
      )}
      {status === "on" && (
        <Button
          variant="secondary"
          className="mt-2.5"
          disabled={busy}
          onClick={() => change(disablePush)}
        >
          <BellOff className="mr-1.5 size-4" strokeWidth={2.6} aria-hidden />
          {t("alertsOff")}
        </Button>
      )}
    </div>
  );
}

export function DailyTracker() {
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
  const ids = [...DEFAULT_TASKS, ...custom.map(customId)];
  const finished = ids.filter((id) => done.includes(id)).length;

  const add = (event: FormEvent) => {
    event.preventDefault();
    addCustomTask(draft);
    setDraft("");
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0">
        <div className="sticky top-[calc(var(--spacing-header)+0.5rem)] z-20 mb-2 flex min-h-14 items-center gap-3 rounded-full border-2 border-line-strong bg-paper py-1.5 pr-4 pl-1.5 shadow-[0_3px_0_var(--edge)] lg:hidden">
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
        <ul className="flex flex-col gap-1.5">
          {DEFAULT_TASKS.map((id) => (
            <Task
              key={id}
              label={t(`tasks.${id}.title`)}
              hint={t(`tasks.${id}.hint`)}
              done={done.includes(id)}
              onToggle={() => toggleTask(id, Date.now())}
            />
          ))}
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

        <div className="mt-4">
          <LeafHeading as="h3" title={t("yoursTitle")} tone="action" className="mb-1" />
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
          <div className="relative">
            <Ring done={finished} total={ids.length} />
            <span className="absolute inset-0 flex items-center justify-center font-display text-subhead font-extrabold tabular-nums">
              {ready ? `${finished}/${ids.length}` : "–"}
            </span>
          </div>
          <div className="min-w-0">
            <p className="font-display text-lead font-extrabold">
              {finished === ids.length && ready ? t("allDone") : t("progress")}
            </p>
            <p className="text-fine text-muted">{t("resetsIn")}</p>
            <p role="timer" className="font-display text-headline font-extrabold tabular-nums">
              {ready ? countdown(secondsUntilReset(now, resetHour)) : "--:--:--"}
            </p>
            <ServerPicker className="mt-1.5 flex items-center" />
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
