"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Check, Link2, Minus, Plus } from "lucide-react";
import { buttonClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";

const WRITE_DELAY_MS = 300;
const COPIED_MS = 2000;
const STEP_BUTTON =
  "inline-flex flex-none cursor-pointer items-center justify-center rounded-ctl border border-line-strong bg-chip text-ink transition-colors duration-150 hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-55";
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

export function wholeDigits(typed: string): string {
  return /^\s*(\d*)/.exec(typed)?.[1] ?? "";
}

export function shownAmount(draft: string | null, value: number, min: number): string {
  if (draft === null) return String(value);
  return draft === "" || Number(draft) === value || Number(draft) < min ? draft : String(value);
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
  const less = useRef<HTMLButtonElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  return (
    <span className="inline-flex items-center gap-1.5">
      <button
        ref={less}
        type="button"
        aria-label={labels.less}
        disabled={value <= min}
        onClick={() => {
          if (value - 1 <= min) more.current?.focus();
          onChange(value - 1);
        }}
        className={button}
      >
        <Minus aria-hidden className="size-4" strokeWidth={3} />
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        enterKeyHint="done"
        aria-label={labels.amount}
        value={shownAmount(draft, value, min)}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const typed = wholeDigits(event.target.value).slice(0, String(max).length);
          setDraft(typed);
          const amount = Number(typed);
          if (typed && amount >= min) onChange(Math.min(max, amount));
        }}
        onBlur={() => setDraft(null)}
        className={cn(
          "w-16 min-w-0 rounded-ctl border border-line-strong bg-paper px-1 text-center text-base font-extrabold text-ink tabular-nums hover:border-line-strong",
          touch ? "h-11" : "h-10",
        )}
      />
      <button
        type="button"
        ref={more}
        aria-label={labels.more}
        disabled={value >= max}
        onClick={() => {
          if (value + 1 >= max) less.current?.focus();
          onChange(value + 1);
        }}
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
