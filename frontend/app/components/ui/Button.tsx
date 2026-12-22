import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/cn";

export interface ButtonStyle {
  variant?: "primary" | "secondary" | "quiet";
  size?: "sm" | "touch" | "compact" | "md";
}

const VARIANTS: Record<NonNullable<ButtonStyle["variant"]>, string> = {
  primary: "bg-action text-action-ink hover:bg-action-press active:bg-action-press",
  secondary: "bg-raise text-ink hover:bg-hover active:bg-peach-deep",
  quiet: "text-ink hover:bg-raise active:bg-peach",
};

const SIZES: Record<NonNullable<ButtonStyle["size"]>, string> = {
  sm: "rounded-ctl min-h-[31px] px-[13px] text-small",
  touch: "rounded-ctl min-h-11 px-[13px] text-small sm:min-h-[31px]",
  compact: "rounded-ctl min-h-11 px-4 text-small",
  md: "rounded-ctl min-h-12 px-[22px] text-small",
};

export function buttonClasses({ variant = "primary", size = "md" }: ButtonStyle = {}): string {
  return cn(
    "inline-flex cursor-pointer items-center justify-center gap-2 leading-none font-extrabold whitespace-nowrap transition-colors duration-150",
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
  return "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-ctl bg-raise text-ink transition-colors duration-150 hover:bg-hover";
}

export function chipClasses({
  pressed = false,
  roomy = false,
  touch = false,
}: { pressed?: boolean; roomy?: boolean; touch?: boolean } = {}): string {
  return cn(
    "inline-flex cursor-pointer items-center gap-1.5 rounded-ctl font-bold whitespace-nowrap transition-colors duration-150",
    roomy
      ? "min-h-11 px-4 text-small"
      : touch
        ? "min-h-11 px-3.5 text-fine sm:min-h-9 sm:px-3"
        : "min-h-8 px-[0.6875rem] text-fine",
    pressed ? "bg-pick text-pick-ink" : "bg-chip text-ink hover:bg-hover",
  );
}
