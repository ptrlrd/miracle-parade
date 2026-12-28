"use client";

import { useState, type ReactNode } from "react";
import { MarketHandSheet } from "@/app/components/tools/MarketHandSheet";
import { MarketImportSheet } from "@/app/components/tools/MarketImportSheet";
import { MarketPictureSheet } from "@/app/components/tools/MarketPictureSheet";
import { MarketScanSheet } from "@/app/components/tools/MarketScanSheet";
import type { PlanetScanControls } from "@/app/components/tools/use-planet-scan";
import { useImportStatus } from "@/app/components/ui/UidImport";
import type { GameServer } from "@/lib/daily-reset";
import type { OwnMarketListing } from "@/lib/editor-api";
import type { ImportOutcome } from "@/lib/uid-import";
import {
  planetStepError,
  type MarketCatalog,
  type MarketDraft,
  type MarketListingFields,
} from "@/lib/market-board";

const GOODS_STEP = 2;

type Stage =
  | { name: "scan" }
  | { name: "import"; draft: MarketDraft }
  | { name: "picture"; draft: MarketDraft }
  | {
      name: "hand";
      draft: MarketDraft;
      startAt?: number;
      imported: { outcome: ImportOutcome; before: MarketDraft; codeServer: GameServer | null } | null;
    };

export function MarketListSheet({
  catalog,
  initial,
  listing,
  scanning,
  signedOut,
  savedServer,
  money,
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
  listing: OwnMarketListing | null;
  scanning: PlanetScanControls;
  signedOut: boolean;
  savedServer: string;
  money: (amount: number) => string;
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
  const status = useImportStatus();
  const [stage, setStage] = useState<Stage>({ name: "scan" });
  const canScan = !ready || scanning.state?.available === true || Boolean(scanning.state?.scan);
  const held = listing?.crops ?? [];
  const back = canScan ? () => setStage({ name: "scan" }) : null;
  if (stage.name === "scan" && canScan) {
    return (
      <MarketScanSheet
        catalog={catalog}
        initial={initial}
        listing={listing}
        controls={scanning}
        ready={ready}
        updating={updating}
        signedOut={signedOut}
        savedServer={savedServer}
        canImport={status === "on"}
        money={money}
        onImport={(draft) => setStage({ name: "import", draft })}
        onPicture={(draft) => setStage({ name: "picture", draft })}
        onByHand={(draft) => setStage({ name: "hand", draft, imported: null })}
        onAddItems={() => setStage({ name: "hand", draft: initial, startAt: GOODS_STEP, imported: null })}
        onRemove={onRemove}
        removing={removing}
        share={share}
        onClose={onClose}
      />
    );
  }
  if (stage.name === "hand") {
    const reviewed =
      stage.imported !== null &&
      stage.imported.codeServer === null &&
      planetStepError(stage.draft, updating ? initial.starCode : null) === null;
    return (
      <MarketHandSheet
        catalog={catalog}
        initial={stage.draft}
        held={held}
        scanned={listing?.source === "scanned"}
        startAt={stage.startAt ?? (reviewed ? 1 : 0)}
        imported={stage.imported}
        ready={ready}
        updating={updating}
        recent={recent}
        now={now}
        onSubmit={onSubmit}
        onRemove={back ? null : onRemove}
        removing={removing}
        share={back ? null : share}
        onBack={back}
        onClose={onClose}
      />
    );
  }
  if (stage.name !== "picture" && status !== "off") {
    return (
      <MarketImportSheet
        catalog={catalog}
        initial={stage.name === "import" ? stage.draft : initial}
        updating={updating}
        pending={status === "unknown"}
        share={back ? null : share}
        onBack={back}
        onImported={(draft, outcome, before, codeServer) =>
          setStage({ name: "hand", draft, imported: { outcome, before, codeServer } })
        }
        onByHand={(draft) => setStage({ name: "hand", draft, imported: null })}
        onPicture={(draft) => setStage({ name: "picture", draft })}
        onClose={onClose}
      />
    );
  }
  return (
    <MarketPictureSheet
      catalog={catalog}
      initial={stage.name === "picture" ? stage.draft : initial}
      ready={ready}
      updating={updating}
      now={now}
      onSubmit={onSubmit}
      onRemove={back ? null : onRemove}
      removing={removing}
      share={back ? null : share}
      onBack={back}
      onByHand={(draft) => setStage({ name: "hand", draft, imported: null })}
      onClose={onClose}
    />
  );
}
