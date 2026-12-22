import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

export function DetailsSection({
  summary,
  id,
  className,
  children,
  collapsible = false,
}: {
  summary: ReactNode;
  id?: string;
  className?: string;
  children: ReactNode;
  collapsible?: boolean;
}) {
  if (!collapsible) {
    return (
      <section id={id} className={cn("flex scroll-mt-24 flex-col gap-3", className)}>
        <h3 className="border-b border-line-strong pb-2 font-display text-subhead font-semibold">{summary}</h3>
        <div className="flex flex-col gap-5">{children}</div>
      </section>
    );
  }
  return (
    <details className={cn("group panel", className)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-display text-subhead font-extrabold [&::-webkit-details-marker]:hidden">
        <span>{summary}</span>
        <ChevronDown
          aria-hidden
          className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none"
          strokeWidth={2.6}
        />
      </summary>
      <div id={id} className="mt-3 flex scroll-mt-24 flex-col gap-5">
        {children}
      </div>
    </details>
  );
}
