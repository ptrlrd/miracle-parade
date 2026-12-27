"use client";

import { useId, useRef, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { useScrollEdges } from "./ScrollFade";

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  name?: string;
  icon?: LucideIcon;
}

export function Segmented<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  onRepeat,
  disabled,
  className,
}: {
  legend: ReactNode;
  name?: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  onRepeat?: (value: T) => void;
  disabled?: boolean;
  className?: string;
}) {
  const fallbackName = useId();
  const group = name ?? fallbackName;
  const box = useRef<HTMLFieldSetElement>(null);
  const edges = useScrollEdges(box);
  return (
    <fieldset
      ref={box}
      {...edges}
      disabled={disabled}
      className={cn(
        "scroll-fade grid min-w-0 auto-cols-fr grid-flow-col gap-1 overflow-x-auto rounded-ctl bg-ground-deep p-1 [scrollbar-width:none]",
        className,
      )}
    >
      <legend className="sr-only">{legend}</legend>
      {options.map((option) => {
        const Icon = option.icon;
        return (
          <label
            key={option.value}
            title={option.name}
            className={cn(
              "relative flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[6px] px-2.5 py-1 text-center text-small leading-[1.1] font-bold text-muted transition-colors duration-150 sm:px-4",
              "not-has-[:checked]:hover:bg-peach has-[:checked]:bg-pick has-[:checked]:text-pick-ink",
              "has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
              "has-[:disabled]:cursor-wait",
            )}
          >
            <input
              type="radio"
              name={group}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              onClick={() => {
                if (value === option.value) onRepeat?.(option.value);
              }}
              aria-label={option.name}
              autoComplete="off"
              className="sr-only"
            />
            {Icon && <Icon aria-hidden className="size-4 flex-none" strokeWidth={2.6} />}
            <span className="break-keep">{option.label}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
