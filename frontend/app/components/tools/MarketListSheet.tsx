"use client";

import { useState } from "react";
import { MarketHandSheet } from "@/app/components/tools/MarketHandSheet";
import { MarketPictureSheet } from "@/app/components/tools/MarketPictureSheet";
import type { MarketCatalog, MarketDraft, MarketListingFields } from "@/lib/market-board";

export function MarketListSheet({
  catalog,
  initial,
  ready,
  updating,
  recent,
  now,
  onSubmit,
  onRemove,
  removing,
  onClose,
}: {
  catalog: MarketCatalog;
  initial: MarketDraft;
  ready: boolean;
  updating: boolean;
  recent: readonly string[];
  now: number | null;
  onSubmit: (listing: MarketListingFields) => Promise<string | null>;
  onRemove: (() => Promise<void>) | null;
  removing: boolean;
  onClose: () => void;
}) {
  const [byHand, setByHand] = useState<MarketDraft | null>(null);
  if (byHand) {
    return (
      <MarketHandSheet
        catalog={catalog}
        initial={byHand}
        ready={ready}
        updating={updating}
        recent={recent}
        now={now}
        onSubmit={onSubmit}
        onRemove={onRemove}
        removing={removing}
        onClose={onClose}
      />
    );
  }
  return (
    <MarketPictureSheet
      catalog={catalog}
      initial={initial}
      ready={ready}
      updating={updating}
      now={now}
      onSubmit={onSubmit}
      onRemove={onRemove}
      removing={removing}
      onByHand={setByHand}
      onClose={onClose}
    />
  );
}
