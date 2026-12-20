import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/cn";

export interface ButtonStyle {
  variant?: "primary" | "secondary" | "quiet";
  size?: "sm" | "touch" | "compact" | "md";
}

const VARIANTS: Record<NonNullable<ButtonStyle["variant"]>, string> = {
  primary:
    "action-edge bg-action text-action-ink hover:bg-action-press active:scale-[0.98] active:bg-action-press",
  secondary:
    "border-[1.5px] border-rule bg-transparent text-ink hover:border-rule-strong active:scale-[0.98]",
  quiet: "text-ink hover:bg-raise active:translate-y-px",
};

const SIZES: Record<NonNullable<ButtonStyle["size"]>, string> = {
  sm: "leaf-sm min-h-[31px] px-[13px] text-small",
  touch: "leaf-sm min-h-11 px-[13px] text-small sm:min-h-[31px]",
  compact: "leaf min-h-10 px-3.5 text-small",
  md: "leaf min-h-11 px-[18px] text-base sm:min-h-10",
};

export function buttonClasses({ variant = "primary", size = "md" }: ButtonStyle = {}): string {
  return cn(
    "inline-flex cursor-pointer items-center justify-center gap-2 font-display leading-none font-extrabold whitespace-nowrap transition-[transform,filter,border-color,background-color] duration-150",
    "disabled:cursor-not-allowed disabled:opacity-55",
    VARIANTS[variant],
    SIZES[size],
  );
}

type ButtonProps = ButtonStyle & ComponentPropsWithoutRef<"button">;

export function Button({ variant, size, className, type = "button", ...rest }: ButtonProps) {
  return (
    <button type={type} className={cn(buttonClasses({ variant, size }), className)} {...rest} />
  );
}

export function iconButtonClasses(): string {
  return "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-raise sm:size-10 text-ink transition-[filter] duration-150 hover:brightness-110";
}

export function chipClasses({
  pressed = false,
  roomy = false,
  touch = false,
}: { pressed?: boolean; roomy?: boolean; touch?: boolean } = {}): string {
  return cn(
    "inline-flex cursor-pointer items-center gap-1.5 rounded-full border-2 font-extrabold whitespace-nowrap transition-colors duration-150",
    roomy
      ? "min-h-10 px-3.5 text-small"
      : touch
        ? "min-h-11 px-3.5 text-fine sm:min-h-9 sm:px-3"
        : "min-h-8 px-[0.6875rem] text-fine",
    pressed
      ? "border-action-press bg-action text-action-ink"
      : "border-line bg-chip text-ink hover:border-line-strong",
  );
}
