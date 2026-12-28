"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { MAX_SERVINGS } from "@/lib/cook-list";
import { typedAmount } from "@/lib/recipe-finder";

export const ROUND =
  "inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-ctl border border-line-strong bg-chip text-ink transition-colors duration-150 hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-55";

export function Stepper({
  name,
  value,
  onChange,
  onOver,
}: {
  name: string;
  value: number;
  onChange: (value: number) => void;
  onOver?: (over: boolean) => void;
}) {
  const t = useTranslations("cookList");
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        aria-label={t("servingsLess", { name })}
        disabled={value <= 1}
        onClick={() => {
          onOver?.(false);
          onChange(value - 1);
        }}
        className={ROUND}
      >
        <Minus aria-hidden className="size-4" strokeWidth={3} />
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        enterKeyHint="done"
        aria-label={t("servingsInput", { name })}
        value={draft ?? String(value)}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const typed = typedAmount(event.target.value, MAX_SERVINGS);
          setDraft(typed.text);
          onOver?.(Number(event.target.value.replace(/\D/g, "")) > MAX_SERVINGS);
          if (typed.amount !== null) onChange(typed.amount);
        }}
        onBlur={() => setDraft(null)}
        className="h-11 w-12 min-w-0 rounded-ctl border border-line-strong bg-paper px-1 text-center text-base font-extrabold text-ink tabular-nums hover:border-line-strong"
      />
      <button
        type="button"
        aria-label={t("servingsMore", { name })}
        disabled={value >= MAX_SERVINGS}
        onClick={() => onChange(value + 1)}
        className={ROUND}
      >
        <Plus aria-hidden className="size-4" strokeWidth={3} />
      </button>
    </span>
  );
}
