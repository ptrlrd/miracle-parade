"use client";

import { useState, type ReactNode } from "react";
import { MarketHandSheet } from "@/app/components/tools/MarketHandSheet";
import { MarketImportSheet } from "@/app/components/tools/MarketImportSheet";
import { MarketPictureSheet } from "@/app/components/tools/MarketPictureSheet";
import { useImportStatus } from "@/app/components/ui/UidImport";
import type { GameServer } from "@/lib/daily-reset";
import type { ImportOutcome } from "@/lib/enka-import";
import {
  planetStepError,
  type MarketCatalog,
  type MarketDraft,
  type MarketListingFields,
} from "@/lib/market-board";

type Stage =
  | { name: "import" }
  | { name: "picture"; draft: MarketDraft }
  | {
      name: "hand";
      draft: MarketDraft;
      imported: { outcome: ImportOutcome; before: MarketDraft; codeServer: GameServer | null } | null;
    };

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
  const status = useImportStatus();
  const [stage, setStage] = useState<Stage>({ name: "import" });
  if (stage.name === "hand") {
    const reviewed =
      stage.imported !== null &&
      stage.imported.codeServer === null &&
      planetStepError(stage.draft, updating ? initial.starCode : null) === null;
    return (
      <MarketHandSheet
        catalog={catalog}
        initial={stage.draft}
        startAt={reviewed ? 1 : 0}
        imported={stage.imported}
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
  if (stage.name === "import" && status !== "off") {
    return (
      <MarketImportSheet
        catalog={catalog}
        initial={initial}
        updating={updating}
        pending={status === "unknown"}
        share={share}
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
      onRemove={onRemove}
      removing={removing}
      share={share}
      onByHand={(draft) => setStage({ name: "hand", draft, imported: null })}
      onClose={onClose}
    />
  );
}
