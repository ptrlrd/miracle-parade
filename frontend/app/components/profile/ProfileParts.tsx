"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { pieceHref, type PieceIndex } from "@/app/components/blueprints/BlueprintParts";
import { Button, IconTile, Tag, chipClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { LOCALE_NAMES } from "@/i18n/locales";
import { artSource } from "@/lib/placeholder-art";
import { toggled, type LookingFor, type PlayTime } from "@/lib/profile-details";
import { cn } from "@/lib/cn";

export interface ChipOption {
  value: string;
  label: string;
}

export function ChipPicker({
  legend,
  hint,
  options,
  selected,
  max,
  onChange,
}: {
  legend: string;
  hint?: string;
  options: readonly ChipOption[];
  selected: readonly string[];
  max: number;
  onChange: (next: string[]) => void;
}) {
  const uid = useId();
  const full = selected.length >= max;
  return (
    <fieldset aria-describedby={hint ? `${uid}-hint` : undefined} className="flex min-w-0 flex-col gap-1.5">
      <legend className="text-small font-bold">{legend}</legend>
      {hint && (
        <span id={`${uid}-hint`} className="text-fine text-muted">
          {hint}
        </span>
      )}
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => {
          const on = selected.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={on}
              disabled={full && !on}
              onClick={() => onChange(toggled(selected, option.value, max))}
              className={cn(chipClasses({ pressed: on, touch: true }), "disabled:cursor-not-allowed disabled:opacity-50")}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function languageOptions(codes: readonly string[]): ChipOption[] {
  return codes.map((code) => ({ value: code, label: LOCALE_NAMES[code as keyof typeof LOCALE_NAMES] ?? code }));
}

export function useDetailNames() {
  const looking = useTranslations("profile.looking");
  const times = useTranslations("profile.times");
  return {
    language: (code: string) => LOCALE_NAMES[code as keyof typeof LOCALE_NAMES] ?? code,
    looking: (tag: string) => looking(tag as LookingFor),
    time: (time: string) => times(time as PlayTime),
  };
}

export function PieceList({
  refs,
  index,
  linked = false,
  onRemove,
}: {
  refs: readonly string[];
  index: PieceIndex | null;
  linked?: boolean;
  onRemove?: (ref: string) => void;
}) {
  const t = useTranslations("profile");
  return (
    <ul className="flex flex-wrap gap-2">
      {refs.map((ref) => {
        const entry = index?.get(ref);
        const name = entry?.name ?? t("unknownPiece");
        const body = (
          <>
            {entry && <IconTile entity={artSource(entry)} size="xs" className="flex-none" />}
            <span className="min-w-0 text-small font-bold break-words">{name}</span>
          </>
        );
        return (
          <li key={ref} className="flex min-w-0 items-center gap-1.5 rounded-ctl bg-panel p-1.5">
            {linked && entry ? (
              <Link href={pieceHref(entry)} className="flex min-w-0 items-center gap-1.5 hover:underline">
                {body}
              </Link>
            ) : (
              <span className="flex min-w-0 items-center gap-1.5">{body}</span>
            )}
            {onRemove && (
              <Button
                type="button"
                variant="quiet"
                size="sm"
                className="min-h-11! min-w-11 flex-none"
                aria-label={t("removePiece", { name })}
                onClick={() => onRemove(ref)}
              >
                <X aria-hidden className="size-4" strokeWidth={2.6} />
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function TagRow({ tags }: { tags: readonly string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((tag) => (
        <Tag key={tag}>{tag}</Tag>
      ))}
    </div>
  );
}
