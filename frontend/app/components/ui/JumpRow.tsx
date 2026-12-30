import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { JumpSpy } from "./JumpSpy";
import { ScrollFade } from "./ScrollFade";

export interface JumpItem {
  id: string;
  label: ReactNode;
  count?: number;
  className?: string;
}

export function JumpRow({
  label,
  chips,
  className,
  sticky = true,
  edge = "bleed",
  title,
}: {
  label: string;
  chips: JumpItem[];
  className?: string;
  sticky?: boolean;
  edge?: "bleed" | "page";
  title?: ReactNode;
}) {
  const inner = (
    <div className="flex items-stretch gap-2">
      {title && <span className="flex shrink-0 items-center pe-2 text-small font-bold whitespace-nowrap text-muted max-md:hidden">{title}</span>}
      <ScrollFade className="min-w-0 flex-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <ul className="flex w-max flex-nowrap">
          {chips.map((chip) => (
            <li key={chip.id} className={cn("flex-none", chip.className)}>
              <a href={`#${chip.id}`} className="jump-link">
                {chip.label}
                {chip.count !== undefined && <span className="ms-1.5 font-semibold tabular-nums">{chip.count}</span>}
              </a>
            </li>
          ))}
        </ul>
      </ScrollFade>
    </div>
  );
  return (
    <nav
      aria-label={label}
      data-jump-bar={sticky ? "" : undefined}
      className={cn(
        sticky && "sticky top-(--spacing-header) z-bar lg:top-16 border-b border-transparent bg-ground data-[pinned]:border-line",
        sticky && edge === "bleed" && "-mx-(--spacing-gutter) px-(--spacing-gutter)",
        className,
      )}
    >
      {edge === "page" ? <div className="container-page">{inner}</div> : inner}
      {sticky && <JumpSpy ids={chips.map((chip) => chip.id)} />}
    </nav>
  );
}
