import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Hyphenated } from "@/app/components/ui/Hyphenated";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

export interface PageBandProps {
  title: ReactNode;
  lead?: ReactNode;
  crumb?: { href: string; label: ReactNode };
  actions?: ReactNode;
  tone?: string;
  count?: ReactNode;
  children?: ReactNode;
  className?: string;
  compact?: boolean;
  inlineActions?: boolean;
  row?: boolean;
}

export function PageBand({ title, lead, crumb, actions, tone, count, children, className, compact, inlineActions, row }: PageBandProps) {
  if (row) {
    return (
      <div className={cn("band-night", tone, className)}>
        <div className="container-page flex min-h-12 items-center gap-1.5 lg:min-h-18">
          {crumb && (
            <>
              <Link href={crumb.href} className="inline-flex min-h-11 min-w-11 items-center text-small font-semibold text-muted no-underline hover:underline">
                {crumb.label}
              </Link>
              <ChevronRight aria-hidden className="size-4 flex-none text-muted rtl:rotate-180" strokeWidth={2.5} />
            </>
          )}
          <h1 className="min-w-0 truncate text-subhead lg:text-headline">{title}</h1>
        </div>
      </div>
    );
  }
  return (
    <div className={cn("band-night", tone, className)}>
      <div className={cn("container-page pb-6 pt-1 sm:pb-8", compact && "max-sm:pb-1")}>
        {crumb && (
          <p className="text-small text-muted">
            <Link href={crumb.href} className="inline-flex min-h-11 min-w-11 items-center font-semibold no-underline hover:underline">
              {crumb.label}
            </Link>
          </p>
        )}
        <div className={cn("flex flex-wrap items-end justify-between gap-x-8 gap-y-3", compact && "max-sm:gap-y-2", !crumb && (compact ? "pt-2 sm:pt-6" : "pt-4 sm:pt-6"))}>
          <header className={cn("min-w-0 max-w-[52rem] flex-1 basis-80", inlineActions && "max-sm:basis-0")}>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <h1 className="min-w-0 text-balance break-words">{typeof title === "string" ? <Hyphenated>{title}</Hyphenated> : title}</h1>
              {count !== undefined && <p className="shrink-0 text-small font-semibold text-muted">{count}</p>}
            </div>
            {lead && !inlineActions && <p className={cn("max-w-measure text-small text-muted sm:mt-2 sm:text-base", compact ? "mt-1" : "mt-2")}>{lead}</p>}
          </header>
          {actions && <div className="flex max-w-full flex-wrap items-center gap-x-4 gap-y-1">{actions}</div>}
        </div>
        {lead && inlineActions && <p className="mt-1 max-w-measure text-small text-muted sm:mt-2 sm:text-base">{lead}</p>}
        {children}
      </div>
    </div>
  );
}

export function PageBody({ children, className, tight }: { children: ReactNode; className?: string; tight?: boolean }) {
  return (
    <div className={cn("container-page flex flex-col pb-10 pt-6 sm:pt-8", tight ? "gap-3 sm:gap-4" : "gap-8 sm:gap-10", className)}>
      {children}
    </div>
  );
}
