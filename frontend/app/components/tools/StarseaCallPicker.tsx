"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { BannerArt } from "@/app/components/ui/BannerArt";
import { ScrollFade } from "@/app/components/ui/ScrollFade";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import type { Banner } from "@/lib/banners";
import type { CallPool } from "@/lib/starsea-call";

export interface PoolPick {
  poolId: string;
  slug: string;
  name: string;
  icon: string | null;
  end: Banner | null;
}

const PLAIN_CLICK = (event: MouseEvent) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

export const TILE_FRAME = "relative block aspect-video w-full overflow-hidden rounded-ctl";

export function StarseaCallPicker({
  picks,
  pools,
  chosen,
  calls,
  onPick,
}: {
  picks: PoolPick[];
  pools: CallPool[];
  chosen: string;
  calls: (poolId: string) => number;
  onPick: (slug: string) => void;
}) {
  const t = useTranslations("starseaCall");
  const row = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const list = row.current;
    const scroller = list?.parentElement;
    const tile = list?.querySelector<HTMLElement>("[aria-current]")?.parentElement;
    if (!scroller || !tile) return;
    const room = scroller.clientWidth - tile.offsetWidth;
    scroller.scrollLeft = Math.max(0, tile.offsetLeft - room / 2);
  }, [chosen]);

  return (
    <ScrollFade className="overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <ul ref={row} className="flex w-max gap-2 lg:w-full">
        {pools.map((pool) => {
          const pick = picks.find((candidate) => candidate.poolId === pool.id);
          const selected = pool.id === chosen;
          const made = calls(pool.id);
          return (
            <li key={pool.id} className="w-44 flex-none lg:min-w-0 lg:flex-1">
              <Link
                href={pick ? `/starsea-call/${pick.slug}` : "/starsea-call"}
                aria-current={selected ? "true" : undefined}
                onClick={(event) => {
                  if (!pick || !PLAIN_CLICK(event)) return;
                  event.preventDefault();
                  onPick(pick.slug);
                }}
                className={cn(
                  TILE_FRAME,
                  "group bg-tile focus-visible:outline-2",
                  selected && "outline-[3px] -outline-offset-[3px] outline-pick",
                )}
              >
                {pick?.icon && (
                  <BannerArt
                    src={pick.icon}
                    alt=""
                    priority
                    className="rounded-none transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                )}
                <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-scrim to-transparent px-2 pt-6 pb-1.5 text-fine leading-tight font-semibold text-snow">
                  {pick?.name ?? pool.name}
                </span>
                {selected && (
                  <span className="absolute top-1.5 left-1.5 flex size-6 items-center justify-center rounded-tag bg-pick text-pick-ink">
                    <Check className="size-4" strokeWidth={3.2} aria-hidden />
                  </span>
                )}
                {made > 0 && (
                  <span className="absolute top-1.5 right-1.5 min-w-6 rounded-tag bg-scrim px-1.5 text-center text-fine font-extrabold tabular-nums text-snow">
                    {made}
                    <span className="sr-only"> {t("callsMade", { count: made })}</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </ScrollFade>
  );
}
