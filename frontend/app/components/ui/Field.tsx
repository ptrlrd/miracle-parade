import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/cn";

export function inputClasses(): string {
  return "h-11 w-full min-w-0 rounded-full border-2 border-line bg-paper px-4 text-base text-ink transition-colors duration-150 placeholder:text-muted hover:border-line-strong sm:h-10 sm:text-small";
}

export function TextInput({ className, type = "text", ...rest }: ComponentPropsWithoutRef<"input">) {
  return <input type={type} className={cn(inputClasses(), className)} {...rest} />;
}

export function Select({
  className,
  children,
  compact = false,
  ...rest
}: ComponentPropsWithoutRef<"select"> & { compact?: boolean }) {
  return (
    <span className={cn("relative inline-flex min-w-0", className)}>
      <select
        className={cn(
          compact
            ? "h-9 w-full min-w-0 rounded-full border-2 border-line bg-paper pl-3 text-fine text-ink transition-colors duration-150 hover:border-line-strong sm:h-8"
            : inputClasses(),
          "cursor-pointer appearance-none font-bold",
          compact ? "pr-8" : "pr-9",
        )}
        {...rest}
      >
        {children}
      </select>
      <svg
        viewBox="0 0 12 12"
        aria-hidden
        className={cn(
          "pointer-events-none absolute top-1/2 -translate-y-1/2 text-ink",
          compact ? "right-3 size-2.5" : "right-3.5 size-3",
        )}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M2.5 4.5 6 8l3.5-3.5" />
      </svg>
    </span>
  );
}
