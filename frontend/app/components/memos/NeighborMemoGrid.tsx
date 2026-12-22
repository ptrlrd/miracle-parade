import { ChevronRight } from "lucide-react";
import { IconTile } from "@/app/components/ui/IconTile";
import { Link } from "@/i18n/navigation";
import { entityHref } from "@/lib/entity-links";
import type { Entity } from "@/types/game-data";

export interface NeighborMemoTile {
  entity: Entity;
  name: string;
  count: number;
  countLabel: string;
  openLabel: string;
}

export function NeighborMemoGrid({ tiles }: { tiles: NeighborMemoTile[] }) {
  return (
    <ul className="grid grid-cols-4 gap-1.5 min-[380px]:grid-cols-5 md:grid-cols-7 lg:grid-cols-2 lg:gap-2 xl:grid-cols-3">
      {tiles.map((tile) => (
        <li
          key={tile.entity.id}
          id={`neighbor-${tile.entity.slug}`}
          className="scroll-mt-40 lg:scroll-mt-24"
        >
          <Link
            href={`${entityHref(tile.entity)}#data-quests`}
            aria-label={`${tile.name}, ${tile.countLabel}. ${tile.openLabel}`}
            className="group flex h-full min-h-11 flex-col items-center gap-1 rounded-ctl px-0.5 py-1 text-center transition-colors duration-150 hover:bg-peach lg:flex-row lg:gap-3 lg:p-2.5 lg:text-left"
          >
            <IconTile entity={tile.entity} size="sm" />
            <span className="min-w-0 lg:flex-1">
              <span className="line-clamp-2 block font-display text-micro leading-tight font-extrabold break-words text-(--accent-text) lg:truncate lg:text-subhead lg:leading-normal">
                {tile.name}
              </span>
              <span className="block text-micro text-muted tabular-nums lg:text-small">
                <span className="lg:hidden">{tile.count}</span>
                <span className="max-lg:hidden">{tile.countLabel}</span>
              </span>
            </span>
            <ChevronRight
              aria-hidden
              className="size-5 shrink-0 text-muted transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none max-lg:hidden"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
