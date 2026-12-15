import type { ReactNode } from "react";

export interface JumpChip {
  id: string;
  label: ReactNode;
  count?: number;
}

export function JumpChips({ label, chips, className }: { label: string; chips: JumpChip[]; className?: string }) {
  return (
    <nav aria-label={label} className={className}>
      <ul className="-mx-3.5 flex gap-1.5 overflow-x-auto px-3.5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
        {chips.map((chip) => (
          <li key={chip.id} className="flex-none">
            <a
              href={`#${chip.id}`}
              className="inline-flex min-h-11 items-center rounded-full border-2 border-line bg-chip px-3.5 text-fine font-extrabold whitespace-nowrap hover:border-line-strong sm:min-h-8 sm:px-3"
            >
              {chip.label}
              {chip.count !== undefined && (
                <span className="ml-1.5 text-muted tabular-nums">{chip.count}</span>
              )}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
