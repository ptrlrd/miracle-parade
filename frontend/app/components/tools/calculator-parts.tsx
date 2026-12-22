"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Check, Link2, Minus, Plus } from "lucide-react";
import { buttonClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";

const WRITE_DELAY_MS = 300;
const COPIED_MS = 2000;
const ROUND_BUTTON =
  "inline-flex size-11 flex-none cursor-pointer sm:size-10 items-center justify-center rounded-ctl border border-line-strong bg-chip text-ink transition-colors duration-150 hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-55";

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

export function QuantityStepper({
  value,
  max,
  onChange,
  labels,
}: {
  value: number;
  max: number;
  onChange: (value: number) => void;
  labels: { less: string; more: string; amount: string };
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-1.5">
      <button
        type="button"
        aria-label={labels.less}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
        className={ROUND_BUTTON}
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
        value={draft ?? String(value)}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const typed = event.target.value.replace(/\D/g, "").slice(0, String(max).length);
          setDraft(typed);
          const amount = Number(typed);
          if (typed && amount >= 1) onChange(Math.min(max, amount));
        }}
        onBlur={() => setDraft(null)}
        className="h-10 w-16 min-w-0 rounded-ctl border border-line-strong bg-paper px-1 text-center text-base font-extrabold text-ink tabular-nums hover:border-line-strong"
      />
      <button
        type="button"
        aria-label={labels.more}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        className={ROUND_BUTTON}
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
