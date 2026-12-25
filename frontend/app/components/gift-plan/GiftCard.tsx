"use client";

import { useTranslations } from "next-intl";
import { TickBox } from "@/app/components/daily/TickBox";
import { GiftTastesBox, type GiftTasteLabels } from "@/app/components/entity/GiftTastes";
import { FoundToggle } from "@/app/components/found";
import { IconTile } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { giftAnchor, type PlanNeighbor } from "@/lib/gift-plan";
import { hasGiftData, tasteItem, tasteTag, type GiftThing } from "@/lib/gift-tastes";

function chips(tags: readonly GiftThing[] | undefined, written: readonly GiftThing[]) {
  return (tags?.length ? tags : written).map(tasteTag);
}

export function GiftCard({
  neighbor,
  gifted,
  onToggle,
  offerFound,
  underGroup,
  tasteLabels,
  noGifts,
}: {
  neighbor: PlanNeighbor;
  gifted: boolean;
  onToggle: () => void;
  offerFound: boolean;
  underGroup: boolean;
  tasteLabels: GiftTasteLabels;
  noGifts: string;
}) {
  const t = useTranslations("giftPlan");
  const giftable = hasGiftData(neighbor);
  const Name = underGroup ? "h4" : "h3";
  return (
    <li
      id={giftAnchor(neighbor.slug)}
      className={cn(
        "min-w-0 scroll-mt-32 rounded-panel border-2 p-3.5 transition-colors duration-150",
        gifted ? "border-action-press bg-action/25" : "border-line bg-paper",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <IconTile entity={neighbor.art} size="lg" className="size-14!" />
        <Name className="min-w-0 flex-1 basis-20 text-subhead leading-tight [overflow-wrap:anywhere]">
          <Link href={neighbor.href} className="link inline-flex min-h-11 items-center">
            {neighbor.name}
          </Link>
        </Name>
        {giftable && (
          <button
            type="button"
            role="checkbox"
            aria-checked={gifted}
            aria-label={t("giftedFor", { name: neighbor.name })}
            onClick={onToggle}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-ctl text-small font-bold"
          >
            <TickBox done={gifted} />
            {t("gifted")}
          </button>
        )}
      </div>
      {giftable ? (
        <GiftTastesBox
          labels={tasteLabels}
          level={underGroup ? "h5" : "h4"}
          loves={neighbor.loved.flatMap(tasteItem)}
          likes={{ items: neighbor.liked.flatMap(tasteItem), tags: chips(neighbor.likedTags, neighbor.alsoLikes) }}
          dislikes={{
            items: neighbor.disliked.flatMap(tasteItem),
            tags: chips(neighbor.dislikedTags, neighbor.alsoDislikes),
          }}
        />
      ) : (
        <p className="mt-3 text-small text-muted">{noGifts}</p>
      )}
      {offerFound && (
        <FoundToggle variant="pill" id={neighbor.id} kind="neighbor" name={neighbor.name} className="mt-4" />
      )}
    </li>
  );
}
