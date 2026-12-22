import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export function Reveal({
  summary,
  children,
  id,
  className = "",
  collapsible = false,
}: {
  summary: ReactNode;
  children: ReactNode;
  id?: string;
  className?: string;
  collapsible?: boolean;
}) {
  if (!collapsible) {
    return (
      <div id={id} className={`scroll-mt-24 ${className}`}>
        <p className="py-1 font-bold text-(--accent-text)">{summary}</p>
        <div className="pt-1 pb-2">{children}</div>
      </div>
    );
  }
  return (
    <details id={id} className={`group scroll-mt-24 ${className}`}>
      <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 font-bold text-(--accent-text) [&::-webkit-details-marker]:hidden">
        <ChevronDown
          aria-hidden
          className="size-4 shrink-0 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
        />
        {summary}
      </summary>
      <div className="pt-1 pb-2">{children}</div>
    </details>
  );
}
