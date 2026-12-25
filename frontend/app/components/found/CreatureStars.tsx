"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Sparkles } from "lucide-react";
import { useTracking } from "@/app/components/account/tracking";
import { cn } from "@/lib/cn";
import { useFound } from "./found-store";
import { nextLevel, useStars, type StarLevel, type StarMark } from "./stars-store";

function StarGlyph({ filled, className }: { filled: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden
      className={cn("size-4 shrink-0", className)}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      <path d="M10 2.2l2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.7z" />
    </svg>
  );
}

const LEVELS: readonly StarLevel[] = [1, 2, 3];

export function useStarsText() {
  const t = useTranslations("stars");
  return (mark: StarMark): string => {
    if (mark.level === 0 && !mark.radiant) return t("none");
    const parts: string[] = [];
    if (mark.level > 0) parts.push(t("level", { count: mark.level }));
    if (mark.radiant) parts.push(t("radiant"));
    return parts.join(", ");
  };
}

function RadiantPatch({ children }: { children?: ReactNode }) {
  return (
    <span
      aria-hidden
      data-radiant
      className="inline-flex h-5 items-center gap-1 rounded-tag bg-tag-warning px-1 text-micro font-bold whitespace-nowrap text-tag-warning-ink"
    >
      <Sparkles className="size-3.5 shrink-0" />
      {children}
    </span>
  );
}

export function StarsLine({ id, className }: { id: string; className?: string }) {
  const { found } = useFound(id, "critter");
  const { mark } = useStars(id);
  const text = useStarsText();
  const t = useTranslations("stars");
  if (!found || (mark.level === 0 && !mark.radiant)) return null;
  return (
    <span data-stars={mark.level} className={cn("inline-flex items-center gap-1.5 text-ink", className)}>
      {mark.level > 0 && (
        <span aria-hidden className="inline-flex">
          {LEVELS.slice(0, mark.level).map((level) => (
            <StarGlyph key={level} filled className="size-3.5" />
          ))}
        </span>
      )}
      {mark.radiant && <RadiantPatch>{t("radiant")}</RadiantPatch>}
      <span className="sr-only">{text(mark)}</span>
    </span>
  );
}

export function StarsCycle({ id, name, className }: { id: string; name: string; className?: string }) {
  const t = useTranslations("stars");
  const { found } = useFound(id, "critter");
  const { mark, set } = useStars(id);
  const track = useTracking();
  const text = useStarsText();
  if (!found) return null;
  const next = nextLevel(mark.level);
  return (
    <button
      type="button"
      data-stars={mark.level}
      aria-label={t("cycle", { name, current: text(mark), next: next === 0 ? t("none") : t("level", { count: next }) })}
      onClick={() => track(() => set({ level: next, radiant: mark.radiant }))}
      className={cn("group/stars inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-ctl", className)}
    >
      <span
        className={cn(
          "inline-flex h-7 items-center gap-px rounded-ctl border-2 bg-chip px-1 transition-colors duration-150",
          mark.level > 0 || mark.radiant ? "border-line-strong text-ink" : "border-line text-muted group-hover/stars:text-ink",
        )}
      >
        {LEVELS.map((level) => (
          <StarGlyph key={level} filled={level <= mark.level} className="size-3" />
        ))}
        {mark.radiant && (
          <span className="ml-1 inline-flex">
            <RadiantPatch />
          </span>
        )}
      </span>
    </button>
  );
}

function ChoiceButton({
  pressed,
  label,
  onClick,
  children,
}: {
  pressed: boolean;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-11 w-full min-w-0 cursor-pointer items-center justify-center gap-1 rounded-ctl border-2 px-1.5 text-small font-extrabold whitespace-nowrap transition-colors duration-150",
        pressed ? "border-pick bg-pick text-pick-ink" : "border-transparent bg-raise text-ink hover:bg-night-3",
      )}
    >
      {children}
    </button>
  );
}

export function StarPicker({ id, name, className }: { id: string; name: string; className?: string }) {
  const t = useTranslations("stars");
  const { mark, set } = useStars(id);
  const track = useTracking();
  return (
    <div
      role="group"
      aria-label={t("group", { name })}
      className={cn("grid w-full grid-cols-[1fr_1fr_1fr_2.1fr] gap-2", className)}
    >
      {LEVELS.map((level) => (
        <ChoiceButton
          key={level}
          pressed={mark.level === level}
          label={t("level", { count: level })}
          onClick={() =>
            track(() => set({ level: mark.level === level ? 0 : level, radiant: mark.radiant }))
          }
        >
          {Array.from({ length: level }, (_, index) => (
            <StarGlyph key={index} filled className="size-3.5" />
          ))}
        </ChoiceButton>
      ))}
      <ChoiceButton
        pressed={mark.radiant}
        label={t("radiant")}
        onClick={() => track(() => set({ level: mark.level, radiant: !mark.radiant }))}
      >
        <Sparkles aria-hidden className="size-4 shrink-0" />
        <span className="min-w-0 truncate">{t("radiant")}</span>
      </ChoiceButton>
    </div>
  );
}
