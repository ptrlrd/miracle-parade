"use client";

import { useState, type ReactNode } from "react";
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
  share,
  onClose,
}: {
  catalog: MarketCatalog;
  initial: MarketDraft;
  ready: boolean;
  updating: boolean;
  recent: readonly string[];
  now: number | null;
  onSubmit: (listing: MarketListingFields) => Promise<string | null>;
  onRemove: (() => Promise<string | null>) | null;
  removing: boolean;
  share: ReactNode;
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
        share={share}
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
      share={share}
      onByHand={setByHand}
      onClose={onClose}
    />
  );
}
