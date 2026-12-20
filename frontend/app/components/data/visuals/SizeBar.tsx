import type { SizeRow } from "@/lib/creature-sizes";

function percent(value: number, scale: number): string {
  return `${((value / scale) * 100).toFixed(3)}%`;
}

export function SizeBar({
  row,
  scale,
  rangeLabel,
  missingLabel,
}: {
  row: SizeRow;
  scale: number;
  rangeLabel: string;
  missingLabel: string;
}) {
  const { range } = row;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 py-2.5 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_6.5rem]">
      <span className="col-start-1 row-start-1 flex min-w-0 items-center gap-2 text-small font-bold">
        {row.icon ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.icon} alt="" width={28} height={28} loading="lazy" decoding="async" className="size-7 flex-none object-contain" />
        ) : null}
        <span className="break-words">{row.label}</span>
      </span>
      {range ? (
        <>
          <span role="img" aria-label={rangeLabel} className="relative col-span-2 row-start-2 block h-3 rounded-full bg-panel sm:col-span-1 sm:col-start-2 sm:row-start-1">
            <span
              aria-hidden
              className="absolute inset-y-0 rounded-full bg-size-range"
              style={{ left: percent(range.min, scale), width: percent(range.max - range.min, scale) }}
            />
          </span>
          <span className="col-start-2 row-start-1 text-end text-small font-extrabold tabular-nums sm:col-start-3" aria-hidden>
            {range.min}–{range.max}
          </span>
        </>
      ) : (
        <span className="col-start-2 row-start-1 text-end text-small text-muted sm:col-span-2 sm:col-start-2">{missingLabel}</span>
      )}
    </li>
  );
}
