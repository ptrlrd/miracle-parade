import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { FACT_ITEM } from "./FactRows";

export interface EarnRow {
  key: string;
  name: ReactNode;
  href: string | null;
  facts: ReactNode;
  end?: ReactNode;
}

export function EarnRows({ rows }: { rows: readonly EarnRow[] }) {
  return (
    <ul className="max-w-[44rem]">
      {rows.map((row) => (
        <li key={row.key} className={FACT_ITEM}>
          <div className="flex min-h-14 items-center gap-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="font-bold leading-snug [overflow-wrap:anywhere]">
                {row.href ? (
                  <Link href={row.href} className="link tap">
                    {row.name}
                  </Link>
                ) : (
                  row.name
                )}
              </p>
              <p className="mt-0.5 text-small text-muted">{row.facts}</p>
            </div>
            {row.end && <p className="max-w-[38%] flex-none text-right text-small font-extrabold text-balance">{row.end}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
