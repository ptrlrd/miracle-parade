import { Link } from "@/i18n/navigation";
import type { PlotKind, Plots } from "@/lib/plots";
import { IconTile } from "./IconTile";

function tileFor(kind: PlotKind) {
  return { id: kind.href, kind: "crop" as const, icon: kind.icon };
}

export function PlotGrid({ plots }: { plots: Plots }) {
  const columns = Math.max(...plots.rows.map((row) => row.length));
  return (
    <div className="flex flex-col gap-3">
      <div
        role="img"
        aria-label={plots.rows
          .map((row) => row.map((kind) => kind.label).join(", "))
          .join("; ")}
        className="grid w-fit gap-1"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 3rem))` }}
      >
        {plots.rows.flatMap((row, rowAt) =>
          row.map((kind, columnAt) => (
            <IconTile
              key={`${rowAt}-${columnAt}`}
              entity={tileFor(kind)}
              size="md"
            />
          )),
        )}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {plots.kinds.map((kind) => (
          <Link
            key={kind.key}
            href={kind.href}
            className="link inline-flex items-center gap-2"
          >
            <IconTile entity={tileFor(kind)} size="xs" />
            {kind.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
