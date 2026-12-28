"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { PartnerLink, ScanCredit } from "@/app/components/tools/ScanCredit";
import { useScanPlace } from "@/app/components/tools/MarketScanSheet";
import { Button } from "@/app/components/ui";
import { isServer } from "@/lib/daily-reset";
import type { OwnMarketListing } from "@/lib/editor-api";
import type { PlanetKeep, PlanetScanRun } from "@/lib/planet-scan";

const LINE = "-mt-1 text-fine leading-relaxed text-muted sm:-mt-2";

function Mark({ children }: { children: ReactNode }) {
  return (
    <span className="ms-1 box-decoration-clone rounded-tag bg-tag-warning px-2 py-0.5 font-bold text-tag-warning-ink">
      {children}
    </span>
  );
}

export function ScanLine({ scan, onShow }: { scan: PlanetScanRun; onShow: () => void }) {
  const t = useTranslations("marketBoard.planetScan");
  const place = useScanPlace()(scan);
  const failed = scan.state === "failed";
  return (
    <div className={`${LINE} flex flex-wrap items-center gap-x-3 gap-y-1`}>
      <p>
        <span role="status" className="font-bold text-ink">
          {failed ? t("failedLine", { code: scan.starCode }) : t("running", { code: scan.starCode })}
        </span>
        {!failed && place && <span className="tabular-nums"> · {place}</span>}
      </p>
      <Button variant="secondary" size="compact" onClick={onShow}>
        {t("show")}
      </Button>
    </div>
  );
}

export function OwnListingLine({
  listing,
  keep,
  age,
  onScanAgain,
}: {
  listing: OwnMarketListing | null;
  keep: PlanetKeep | null;
  age: (moment: string) => string;
  onScanAgain: ((listing: OwnMarketListing) => void) | null;
}) {
  const t = useTranslations("marketBoard.own");
  const ps = useTranslations("marketBoard.planetScan");
  const serverName = useTranslations("server.names");
  const keepNote = keep?.ended ? ps("keepEnded", { code: keep.starCode }) : keep?.missed ? ps("missed") : null;
  if (!listing) return keepNote ? <p className={LINE}>{keepNote}</p> : null;
  const { scan } = listing;
  return (
    <div className={`${LINE} flex flex-col items-start gap-1`}>
      <p>
        {t("title")}{" "}
        <b className="font-display text-small tracking-wide text-ink tabular-nums">{listing.starCode}</b>
        {isServer(listing.server) && <> · {serverName(listing.server)}</>} ·{" "}
        {scan ? ps("scanned", { age: age(scan.scannedAt) }) : ps("reported", { age: age(listing.savedAt) })}
        {listing.cropsExpired && <Mark>{t("cropsExpired")}</Mark>}
        {listing.shopExpired && <Mark>{t("shopExpired")}</Mark>}
        {listing.hidden && <Mark>{t("hidden")}</Mark>}
      </p>
      {scan && scan.stockCount !== null && (
        <p>
          {ps("ownStock", { count: scan.stockCount })} <PartnerLink>{ps("seeStock")}</PartnerLink>
        </p>
      )}
      {scan && <ScanCredit />}
      {keepNote && <p>{keepNote}</p>}
      {scan && listing.cropsExpired && onScanAgain && (
        <Button size="compact" onClick={() => onScanAgain(listing)}>
          {ps("again")}
        </Button>
      )}
    </div>
  );
}
