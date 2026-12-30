"use client";

import { useLayoutEffect, useRef, useState, type Dispatch } from "react";
import { useTranslations } from "next-intl";
import { SpecimenArt } from "@/app/components/art/SpecimenArt";
import { cn } from "@/lib/cn";
import type { FinderGrade } from "@/lib/finder-grade";
import type { ArtSource } from "@/lib/placeholder-art";
import { rarityTier } from "@/lib/rarity";
import { placeNeedLabel, type NeedLabelEvent } from "./need-label";

export interface RecipeNeed {
  id: string;
  name: string;
  count: number;
  art?: ArtSource;
  grade?: FinderGrade;
}

function NeedLabel({ need }: { need: RecipeNeed }) {
  const ref = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    const label = ref.current;
    const list = label?.parentElement;
    const picture = list?.querySelector("[data-open]")?.firstElementChild;
    const scroller = list?.closest("[data-need-scroll]");
    if (!label || !list || !picture || !scroller) return;
    const place = () => {
      const spot = placeNeedLabel({
        list: list.getBoundingClientRect(),
        picture: picture.getBoundingClientRect(),
        label: label.getBoundingClientRect(),
        scrollTop: scroller.getBoundingClientRect().top,
      });
      label.style.left = `${spot.left}px`;
      label.style.top = `${spot.top}px`;
      label.style.setProperty("--pointer", `${spot.pointer}px`);
      label.toggleAttribute("data-below", spot.below);
    };
    place();
    scroller.addEventListener("scroll", place);
    window.addEventListener("resize", place);
    return () => {
      scroller.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, [need.id, need.name, need.count]);
  return (
    <li
      ref={ref}
      aria-hidden
      className="group/label pointer-events-none absolute top-0 left-0 z-lift w-max max-w-[min(16rem,calc(100%-4px))] rounded-ctl bg-pick px-2.5 py-1 text-fine font-bold [overflow-wrap:anywhere] text-pick-ink"
    >
      {need.name} ×{need.count}
      <span className="absolute -bottom-1 left-[var(--pointer)] size-2 -translate-x-1/2 rotate-45 bg-pick group-data-below/label:-top-1 group-data-below/label:bottom-auto" />
    </li>
  );
}

function GradeMark({ grade }: { grade: FinderGrade }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" data-tier={rarityTier(grade)} className="grade-mark">
      {grade === 3 ? (
        <path d="M8 1.500l1.900 4.300 4.600.500-3.400 3.100.900 4.600L8 11.700 4 14l.900-4.600L1.500 6.300l4.600-.500z" />
      ) : (
        <path d="M8 1.500l5 6.500-5 6.500L3 8z" />
      )}
    </svg>
  );
}

function NeedButton({
  need,
  open,
  onLabel,
}: {
  need: RecipeNeed;
  open: boolean;
  onLabel: Dispatch<NeedLabelEvent>;
}) {
  const t = useTranslations("cookList");
  const [failed, setFailed] = useState(false);
  const { id, name, count, art, grade } = need;
  return (
    <button
      type="button"
      data-need={id}
      data-open={open || undefined}
      aria-label={t("rowNeed", { name, count })}
      onPointerEnter={(event) => onLabel({ type: "enter", id, pointer: event.pointerType })}
      onPointerLeave={(event) => onLabel({ type: "leave", id, pointer: event.pointerType })}
      onFocus={(event) => onLabel({ type: "focus", id, visible: event.currentTarget.matches(":focus-visible") })}
      onBlur={() => onLabel({ type: "blur", id })}
      onClick={() => onLabel({ type: "click", id })}
      onErrorCapture={() => setFailed(true)}
      className={cn(
        "inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-0.5 rounded-ctl px-1 text-start text-fine font-bold text-ink tabular-nums focus-visible:-outline-offset-2 sm:pointer-fine:min-h-9",
        open && "bg-raise",
      )}
    >
      {art?.icon && !failed ? (
        <span className="relative inline-flex shrink-0">
          <SpecimenArt source={art} className="size-8" />
          {grade && <GradeMark grade={grade} />}
        </span>
      ) : (
        <span aria-hidden className="min-w-0 [overflow-wrap:anywhere]">
          {name}
        </span>
      )}
      <span aria-hidden>×{count}</span>
    </button>
  );
}

export function RecipeNeeds({
  recipe,
  needs,
  openLabel,
  onLabel,
}: {
  recipe: string;
  needs: RecipeNeed[];
  openLabel: string | null;
  onLabel: Dispatch<NeedLabelEvent>;
}) {
  const t = useTranslations("cookList");
  const labeled = needs.find((need) => need.id === openLabel);
  return (
    <ul
      aria-label={t("rowNeedsLabel", { name: recipe })}
      className="relative col-span-2 row-start-2 -ms-1 flex flex-wrap gap-x-1 sm:col-span-1"
    >
      {needs.map((need) => (
        <li key={need.id} className="flex min-w-0">
          <NeedButton need={need} open={need === labeled} onLabel={onLabel} />
        </li>
      ))}
      {labeled && <NeedLabel need={labeled} />}
    </ul>
  );
}
