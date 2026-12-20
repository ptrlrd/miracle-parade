import type { ReactNode } from "react";

export interface JumpChip {
  id: string;
  label: ReactNode;
  count?: number;
}

export function JumpChips({ label, chips, className }: { label: string; chips: JumpChip[]; className?: string }) {
  return (
    <nav aria-label={label} className={className}>
      <ul className="flex flex-wrap gap-1.5">
        {chips.map((chip) => (
          <li key={chip.id} className="max-w-full flex-none">
            <a
              href={`#${chip.id}`}
              className="inline-flex min-h-11 max-w-full items-center rounded-full border-2 border-line bg-chip px-3.5 py-1 text-fine font-extrabold break-words hover:border-line-strong sm:min-h-8 sm:px-3"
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
