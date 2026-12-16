"use client";

import { BlueprintCard, usePieceIndex } from "@/app/components/blueprints/BlueprintParts";
import { tagNames, type Blueprint, type BlueprintTags } from "@/lib/blueprints";
import { cn } from "@/lib/cn";

export function BlueprintGrid({
  blueprints,
  tags,
  className,
}: {
  blueprints: Blueprint[];
  tags: BlueprintTags;
  className?: string;
}) {
  const index = usePieceIndex();
  const placeNames = tagNames(tags.places);
  const styleNames = tagNames(tags.styles);
  return (
    <ul className={cn("grid gap-3 sm:grid-cols-2 xl:grid-cols-3", className)}>
      {blueprints.map((blueprint) => (
        <li key={blueprint.id} className="min-w-0">
          <BlueprintCard blueprint={blueprint} placeNames={placeNames} styleNames={styleNames} index={index} />
        </li>
      ))}
    </ul>
  );
}
