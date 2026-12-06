import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function RuledList({ className, ...rest }: ComponentPropsWithoutRef<"dl">) {
  return <dl className={cn("border-t-2 border-dashed border-rule", className)} {...rest} />;
}

export interface RuledRowProps {
  label: ReactNode;
  children: ReactNode;
  className?: string;
}

export function RuledRow({ label, children, className }: RuledRowProps) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-4 border-b-2 border-dashed border-rule py-2",
        className,
      )}
    >
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-right font-bold text-ink tabular-nums">{children}</dd>
    </div>
  );
}
