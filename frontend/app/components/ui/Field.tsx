import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/cn";

export function inputClasses(): string {
  return "h-11 w-full min-w-0 rounded-full border-2 border-line bg-paper px-4 text-base text-ink transition-colors duration-150 placeholder:text-muted hover:border-line-strong sm:h-10 sm:text-small";
}

export function TextInput({ className, type = "text", ...rest }: ComponentPropsWithoutRef<"input">) {
  return <input type={type} className={cn(inputClasses(), className)} {...rest} />;
}

export function Select({ className, children, ...rest }: ComponentPropsWithoutRef<"select">) {
  return (
    <span className={cn("relative inline-flex min-w-0", className)}>
      <select
        className={cn(inputClasses(), "cursor-pointer appearance-none pr-9 font-bold")}
        {...rest}
      >
        {children}
      </select>
      <svg
        viewBox="0 0 12 12"
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3.5 size-3 -translate-y-1/2 text-ink"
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
