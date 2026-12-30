"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Check, Link2, Minus, Plus } from "lucide-react";
import { buttonClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";

const WRITE_DELAY_MS = 300;
const COPIED_MS = 2000;
const AMOUNT_TEXT_LENGTH = 12;
const STEP_BUTTON =
  "inline-flex flex-none cursor-pointer items-center justify-center rounded-ctl border border-line-strong bg-chip text-ink transition-colors duration-150 hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-55 aria-disabled:cursor-not-allowed aria-disabled:opacity-55";
const ROUND_BUTTON = `${STEP_BUTTON} size-11 sm:size-10`;
const TOUCH_BUTTON = `${STEP_BUTTON} size-11`;

function subscribeHistory(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

function readSearch(): string {
  return window.location.search;
}

export function useAddressState<T>(
  read: (params: URLSearchParams) => T,
  write: (params: URLSearchParams, value: T) => void,
): { value: T; change: (update: (current: T) => T) => void; link: () => string } {
  const search = useSyncExternalStore(subscribeHistory, readSearch, () => "");
  const saved = useMemo(() => read(new URLSearchParams(search)), [search, read]);
  const [edited, setEdited] = useState<T | null>(null);
  const value = edited ?? saved;

  const urlFor = useCallback(
    (next: T): URL => {
      const url = new URL(window.location.href);
      write(url.searchParams, next);
      return url;
    },
    [write],
  );

  useEffect(() => {
    if (edited === null) return;
    const timer = window.setTimeout(
      () => window.history.replaceState(window.history.state, "", urlFor(edited)),
      WRITE_DELAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [edited, urlFor]);

  const change = useCallback(
    (update: (current: T) => T) => setEdited((current) => update(current ?? saved)),
    [saved],
  );
  const link = useCallback(() => urlFor(value).href, [urlFor, value]);
  return { value, change, link };
}

export function typedAmount(typed: string): string {
  return typed.replace(/[^\d.,\s-]/g, "").slice(0, AMOUNT_TEXT_LENGTH);
}

export function wholeAmount(typed: string): number | null {
  const whole = typed
    .replace(/\.[^]*$/, "")
    .replace(/,\d{1,2}\s*$/, "")
    .replace(/\D/g, "");
  return whole ? Number(whole) : null;
}

export function takenAmount(typed: string, min: number, max: number): number | null {
  const amount = wholeAmount(typed);
  return amount === null || amount < min ? null : Math.min(max, amount);
}

export function shownAmount(draft: string | null, value: number, min: number): string {
  if (draft === null) return String(value);
  const amount = wholeAmount(draft);
  return amount === null || amount === value || amount < min ? draft : String(value);
}

export function stepped(value: number, by: 1 | -1, min: number, max: number): number | null {
  const next = value + by;
  return next < min || next > max ? null : next;
}

export function QuantityStepper({
  value,
  min = 1,
  max,
  onChange,
  labels,
  touch = false,
}: {
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
  labels: { less: string; more: string; amount: string };
  touch?: boolean;
}) {
  const button = touch ? TOUCH_BUTTON : ROUND_BUTTON;
  const [draft, setDraft] = useState<string | null>(null);
  const step = (by: 1 | -1) => {
    const next = stepped(value, by, min, max);
    if (next === null) return;
    setDraft(null);
    onChange(next);
  };
  return (
    <span className="inline-flex items-center gap-1.5">
      <button
        type="button"
        aria-label={labels.less}
        aria-disabled={stepped(value, -1, min, max) === null}
        onClick={() => step(-1)}
        className={button}
      >
        <Minus aria-hidden className="size-4" strokeWidth={3} />
      </button>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        enterKeyHint="done"
        aria-label={labels.amount}
        value={shownAmount(draft, value, min)}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const typed = typedAmount(event.target.value);
          setDraft(typed);
          const amount = takenAmount(typed, min, max);
          if (amount !== null) onChange(amount);
        }}
        onBlur={() => setDraft(null)}
        className={cn(
          "w-16 min-w-0 rounded-ctl border border-line-strong bg-paper px-1 text-center text-base font-extrabold text-ink tabular-nums hover:border-line-strong",
          touch ? "h-11" : "h-10",
        )}
      />
      <button
        type="button"
        aria-label={labels.more}
        aria-disabled={stepped(value, 1, min, max) === null}
        onClick={() => step(1)}
        className={button}
      >
        <Plus aria-hidden className="size-4" strokeWidth={3} />
      </button>
    </span>
  );
}

export function CopyLinkButton({
  link,
  label,
  copiedLabel,
  className,
}: {
  link: () => string;
  label: string;
  copiedLabel: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link());
      setCopied(true);
      window.setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className={cn(buttonClasses({ variant: "secondary", size: "sm" }), className)}
    >
      {copied ? (
        <Check aria-hidden className="size-4" strokeWidth={3} />
      ) : (
        <Link2 aria-hidden className="size-4" strokeWidth={2.6} />
      )}
      <span role="status">{copied ? copiedLabel : label}</span>
    </button>
  );
}

export function roundButtonClasses(): string {
  return ROUND_BUTTON;
}
