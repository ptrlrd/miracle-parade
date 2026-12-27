"use client";

import { SpecimenArt } from "@/app/components/art/SpecimenArt";
import { FoundPieces } from "@/app/components/found";
import { EntryCard } from "@/app/components/ui/EntryCard";
import { SceneArt } from "@/app/components/ui/SceneArt";
import { BrowseValueView } from "./BrowseValueView";
import type { PreviewHandlers } from "./HoverPreview";
import type { BrowseCard } from "./types";

const FIRST_ROWS = 4;
const CARD_SIZES = "(min-width: 80rem) 19rem, (min-width: 64rem) 31vw, 48vw";

export function SceneCard({
  item,
  handlers,
  eager = false,
}: {
  item: BrowseCard;
  handlers: PreviewHandlers;
  eager?: boolean;
}) {
  return (
    <EntryCard
      href={item.href}
      title={item.name}
      as="h2"
      tone="furniture"
      linkProps={{ ...handlers, "data-browse-main": "" }}
      hero={
        item.scene ? (
          <SceneArt scene={item.scene} sizes={CARD_SIZES} eager={eager} />
        ) : (
          <SpecimenArt source={item.art} eager={eager} className="h-[82%]" />
        )
      }
      meta={
        <span className="flex flex-col tabular-nums sm:flex-row sm:flex-wrap sm:gap-x-2">
          <BrowseValueView value={item.fields.count} variant="plate" />
          <FoundPieces ids={item.pieceIds ?? []} className="font-extrabold text-ink" />
        </span>
      }
      className="[&_.entry-card-hero]:aspect-[2/1] max-sm:[&_.entry-card-body]:p-2.5 max-sm:[&_.entry-card-title]:text-lead max-sm:[&_.entry-card-title]:leading-tight"
    />
  );
}

export function SceneGrid({
  items,
  handlersFor,
  phoneFrom,
}: {
  items: BrowseCard[];
  handlersFor: (item: BrowseCard) => PreviewHandlers;
  phoneFrom?: number;
}) {
  return (
    <ul className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
      {items.map((item, index) => (
        <li
          key={item.id}
          data-preview-anchor
          {...(phoneFrom !== undefined && index >= phoneFrom ? { "data-phone-hidden": "" } : {})}
          className="min-w-0"
        >
          <SceneCard item={item} handlers={handlersFor(item)} eager={index < FIRST_ROWS} />
        </li>
      ))}
    </ul>
  );
}
