"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Check, Flag } from "lucide-react";
import {
  refreshAccount,
  useAccount,
} from "@/app/components/account/account-store";
import { Button } from "@/app/components/ui";
import { ApiError, editorApi } from "@/lib/editor-api";
import { cn } from "@/lib/cn";

const HAVE_KEY = "mp-codes-have";
const REPORTED_KEY = "mp-codes-reported";
const CHANGE_EVENT = "mp-codes-change";
const KEPT_MAX = 300;

function read(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function parse(raw: string): string[] {
  try {
    const data: unknown = JSON.parse(raw || "[]");
    return Array.isArray(data)
      ? data.filter((code): code is string => typeof code === "string")
      : [];
  } catch {
    return [];
  }
}

function toggle(key: string, code: string, on: boolean): void {
  const rest = parse(read(key)).filter((known) => known !== code);
  try {
    window.localStorage.setItem(
      key,
      JSON.stringify((on ? [code, ...rest] : rest).slice(0, KEPT_MAX)),
    );
  } catch {}
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

const nothingStored = () => "";

function useCodeSet(key: string): ReadonlySet<string> {
  const raw = useSyncExternalStore(subscribe, () => read(key), nothingStored);
  return useMemo(() => new Set(parse(raw)), [raw]);
}

export function CodeHaveBox({ code, labeled = false }: { code: string; labeled?: boolean }) {
  const t = useTranslations("codes");
  const have = useCodeSet(HAVE_KEY).has(code);
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-center justify-center gap-2 font-bold",
        !labeled && "min-w-11 sm:min-h-9 sm:min-w-9",
      )}
    >
      <input
        type="checkbox"
        data-have
        checked={have}
        onChange={(event) => toggle(HAVE_KEY, code, event.target.checked)}
        aria-label={t("haveLabel", { code })}
        className="size-6 cursor-pointer accent-[var(--action)]"
      />
      {labeled && <span aria-hidden className="whitespace-nowrap">{t("have")}</span>}
    </label>
  );
}

type Problem = "slow" | "failed" | null;

export function CodeReportButton({ code }: { code: string }) {
  const t = useTranslations("codes");
  useAccount();
  const reported = useCodeSet(REPORTED_KEY).has(code);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);

  async function send(retried = false): Promise<void> {
    try {
      await editorApi.reportCode(code);
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0;
      if (status === 403 && !retried) {
        await refreshAccount();
        return send(true);
      }
      if (status !== 409) {
        setProblem(status === 429 ? "slow" : "failed");
        return;
      }
    }
    toggle(REPORTED_KEY, code, true);
  }

  if (reported) {
    return (
      <span
        role="status"
        className="inline-flex items-center gap-1.5 font-bold whitespace-nowrap text-muted"
      >
        <Check aria-hidden className="size-4 flex-none" strokeWidth={3} />
        {t("reported")}
      </span>
    );
  }
  if (asking) {
    return (
      <span role="group" aria-label={t("reportLabel", { code })} className="inline-flex flex-wrap items-center gap-1.5">
        <span className="text-fine font-bold">{t("reportAsk")}</span>
        <Button
          variant="secondary"
          size="sm"
          className="max-sm:min-h-11"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setProblem(null);
            void send().finally(() => {
              setBusy(false);
              setAsking(false);
            });
          }}
        >
          <Flag aria-hidden className="size-4 flex-none" />
          {t("reportYes")}
        </Button>
        <Button variant="quiet" size="sm" className="max-sm:min-h-11" disabled={busy} onClick={() => setAsking(false)}>
          {t("reportNo")}
        </Button>
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        aria-label={t("reportLabel", { code })}
        onClick={() => setAsking(true)}
        className="inline-flex min-h-11 cursor-pointer items-center text-fine font-bold text-muted underline decoration-dotted underline-offset-4 hover:text-ink sm:min-h-8"
      >
        {t("report")}
      </button>
      {problem && (
        <p role="alert" className="mt-1 max-w-[14rem] text-fine">
          {t(problem === "slow" ? "reportSlow" : "reportFailed")}
        </p>
      )}
    </>
  );
}
