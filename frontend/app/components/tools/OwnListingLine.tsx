"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { PartnerLink, ScanCredit } from "@/app/components/tools/ScanCredit";
import { useScanPlace } from "@/app/components/tools/MarketScanSheet";
import { clockTime, relativeAge, useTimedWords } from "@/app/components/tools/scan-words";
import { Button } from "@/app/components/ui";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { isServer } from "@/lib/daily-reset";
import type { OwnMarketListing } from "@/lib/editor-api";
import type { PlanetKeep, PlanetScanRun } from "@/lib/planet-scan";

const LINE = "-mt-1 text-fine leading-relaxed text-muted sm:-mt-2";

function Mark({ children }: { children: ReactNode }) {
  return (
    <span className="box-decoration-clone max-sm:mt-1 max-sm:block max-sm:w-fit sm:ms-1 rounded-tag bg-tag-warning px-2 py-0.5 font-bold text-tag-warning-ink">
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
  now,
  onScanAgain,
}: {
  listing: OwnMarketListing | null;
  keep: PlanetKeep | null;
  now: number | null;
  onScanAgain: ((listing: OwnMarketListing) => void) | null;
}) {
  const t = useTranslations("marketBoard.own");
  const ps = useTranslations("marketBoard.planetScan");
  const serverName = useTranslations("server.names");
  const local = useSiteFormatter();
  const { isTranslated, formatFor } = useTimedWords();
  const keepNote = keep?.ended ? ps("keepEnded", { code: keep.starCode }) : keep?.missed ? ps("missed") : null;
  if (!listing) return keepNote ? <p className={LINE}>{keepNote}</p> : null;
  const { scan } = listing;
  const typedAge = relativeAge(local, listing.savedAt, now);
  const reported = isTranslated("planetScan.reported") ? ps("reported", { age: typedAge }) : typedAge;
  const scanned = ({ scannedAt, cropsUntil }: NonNullable<typeof scan>) =>
    listing.cropsExpired
      ? ps("scanned", { age: relativeAge(formatFor("planetScan.scanned"), scannedAt, now) })
      : ps("scannedUntil", {
          age: relativeAge(formatFor("planetScan.scannedUntil"), scannedAt, now),
          time: clockTime(formatFor("planetScan.scannedUntil"), cropsUntil),
        });
  const ended = scan
    ? ps("ended", { time: clockTime(formatFor("planetScan.ended"), scan.cropsUntil) })
    : t("cropsExpired");
  return (
    <div className={`${LINE} flex flex-col items-start gap-1`}>
      <p>
        {t("title")}{" "}
        <b className="font-display text-small tracking-wide text-ink tabular-nums">{listing.starCode}</b>
        {isServer(listing.server) && <> · {serverName(listing.server)}</>} ·{" "}
        {scan ? scanned(scan) : reported}
        {listing.cropsExpired && <Mark>{ended}</Mark>}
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
