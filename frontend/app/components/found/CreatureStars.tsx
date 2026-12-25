"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Sparkles } from "lucide-react";
import { useTracking } from "@/app/components/account/tracking";
import { cn } from "@/lib/cn";
import type { EntityKind } from "@/types/game-data";
import { useFound } from "./found-store";
import { flipRadiant, stepStars, useStars, type StarLevel, type StarMark } from "./stars-store";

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

function RadiantPatch() {
  const t = useTranslations("stars");
  return (
    <span
      aria-hidden
      className="inline-flex h-5 items-center gap-1 rounded-tag bg-tag-warning px-1 text-micro font-bold whitespace-nowrap text-tag-warning-ink"
    >
      <Sparkles className="size-3.5 shrink-0 fill-current" />
      {t("radiant")}
    </span>
  );
}

function FilledStars({ level }: { level: StarLevel }) {
  if (level === 0) return null;
  return (
    <span aria-hidden className="inline-flex">
      {LEVELS.slice(0, level).map((each) => (
        <StarGlyph key={each} filled className="size-3.5" />
      ))}
    </span>
  );
}

export function StarsLine({ id, className }: { id: string; className?: string }) {
  const { found } = useFound(id, "critter");
  const { mark } = useStars(id);
  const text = useStarsText();
  if (!found || (mark.level === 0 && !mark.radiant)) return null;
  return (
    <span data-stars={mark.level} className={cn("inline-flex items-center gap-1.5 text-ink", className)}>
      <FilledStars level={mark.level} />
      {mark.radiant && <RadiantPatch />}
      <span className="sr-only">{text(mark)}</span>
    </span>
  );
}

export function RadiantToggle({
  id,
  kind,
  name,
  variant = "icon",
  className,
}: {
  id: string;
  kind: EntityKind;
  name: string;
  variant?: "icon" | "tag";
  className?: string;
}) {
  const t = useTranslations("stars");
  const { found } = useFound(id, kind);
  const { mark, set } = useStars(id);
  const track = useTracking();
  if (kind !== "critter" || !found) return null;
  const tag = variant === "tag";
  return (
    <button
      type="button"
      aria-pressed={mark.radiant}
      aria-label={t(mark.radiant ? "unmarkRadiant" : "markRadiant", { name })}
      title={t("radiant")}
      onClick={() => track(() => set(flipRadiant(mark)))}
      className={cn(
        "group/radiant inline-flex shrink-0 cursor-pointer items-center justify-center rounded-ctl",
        tag ? "min-h-8" : "h-11 w-8",
        className,
      )}
    >
      <span
        className={cn(
          "inline-flex items-center justify-center border-2 transition-colors duration-150",
          tag ? "h-6 gap-1 rounded-tag px-1.5 text-micro font-bold whitespace-nowrap" : "size-7 rounded-ctl",
          mark.radiant
            ? "border-tag-warning-ink bg-tag-warning text-tag-warning-ink"
            : "border-line-strong bg-chip text-muted group-hover/radiant:text-ink",
        )}
      >
        <Sparkles aria-hidden className={cn("size-3.5 shrink-0", mark.radiant && "fill-current")} />
        {tag && t("radiant")}
      </span>
    </button>
  );
}

export function StarsRow({ id, kind, name, className }: { id: string; kind: EntityKind; name: string; className?: string }) {
  const { found } = useFound(id, kind);
  const { mark } = useStars(id);
  const t = useTranslations("stars");
  if (kind !== "critter" || !found) return null;
  return (
    <div data-stars={mark.level} className={cn("flex items-center gap-1.5 text-ink", className)}>
      <FilledStars level={mark.level} />
      {mark.level > 0 && <span className="sr-only">{t("level", { count: mark.level })}</span>}
      <RadiantToggle id={id} kind={kind} name={name} variant="tag" />
    </div>
  );
}

export function StarsCycle({ id, name, className }: { id: string; name: string; className?: string }) {
  const t = useTranslations("stars");
  const { found } = useFound(id, "critter");
  const { mark, set } = useStars(id);
  const track = useTracking();
  const text = useStarsText();
  if (!found) return null;
  const stepped = stepStars(mark);
  return (
    <button
      type="button"
      data-stars={mark.level}
      aria-label={t("cycle", {
        name,
        current: text({ level: mark.level, radiant: false }),
        next: text({ level: stepped.level, radiant: false }),
      })}
      onClick={() => track(() => set(stepped))}
      className={cn("group/stars inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-ctl", className)}
    >
      <span
        className={cn(
          "inline-flex h-7 items-center gap-px rounded-ctl border-2 bg-chip px-1 transition-colors duration-150",
          mark.level > 0 ? "border-line-strong text-ink" : "border-line text-muted group-hover/stars:text-ink",
        )}
      >
        {LEVELS.map((level) => (
          <StarGlyph key={level} filled={level <= mark.level} className="size-3" />
        ))}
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
        onClick={() => track(() => set(flipRadiant(mark)))}
      >
        <Sparkles aria-hidden className="size-4 shrink-0" />
        <span className="min-w-0 truncate">{t("radiant")}</span>
      </ChoiceButton>
    </div>
  );
}
