"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Check, Copy } from "lucide-react";
import { ConfirmButton, copyText } from "@/app/components/tools/FriendBoard";
import { ReportButton, ReportForm } from "@/app/components/tools/MarketReport";
import { Notice } from "@/app/components/contribute/shared";
import { clockTime, relativeAge, useTimedWords } from "@/app/components/tools/scan-words";
import { Status } from "@/app/components/ui";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { cn } from "@/lib/cn";
import { meterPosition } from "@/lib/market-board";
import type { OfferSource } from "@/lib/planet-scan";

const COPIED_MS = 2000;

export function RangeMeter({ price, min, max }: { price: number; min: number; max: number }) {
  const at = meterPosition(price, min, max) * 100;
  return (
    <span aria-hidden className="relative block h-2 w-full rounded-ctl bg-panel-edge">
      <span
        className="absolute inset-y-0 left-0 rounded-ctl bg-action"
        style={{ width: `${at}%` }}
      />
      <span
        className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-ctl border border-line bg-action"
        style={{ left: `${at}%` }}
      />
    </span>
  );
}

export function PriceFrom({
  best,
  usual,
  money,
  className,
}: {
  best: number | null;
  usual: number | null;
  money: (amount: number) => string;
  className?: string;
}) {
  const t = useTranslations("marketBoard.board");
  if (best === null && usual === null) {
    return <span className={cn("text-muted", className)}>{t("noPrice")}</span>;
  }
  return (
    <span className={cn("flex flex-wrap items-baseline gap-x-1.5 tabular-nums", className)}>
      {best !== null && <b className="font-extrabold text-ink">{t("from", { price: money(best) })}</b>}
      {usual !== null &&
        (best === null ? (
          <span>{money(usual)}</span>
        ) : best < usual ? (
          <s className="text-muted">{money(usual)}</s>
        ) : null)}
    </span>
  );
}

export interface PlanetOffer extends OfferSource {
  listingId: string | null;
  starCode: string;
  name: string;
  savedAt: string;
  price: number | null;
}

export function StarCodeRow({
  offer,
  price,
  now,
  mine,
  admin,
  onRemove,
}: {
  offer: PlanetOffer;
  price: ReactNode;
  now: number | null;
  mine: boolean;
  admin: boolean;
  onRemove: (listingId: string) => void;
}) {
  const t = useTranslations("marketBoard.sheet");
  const ps = useTranslations("marketBoard.planetScan");
  const fb = useTranslations("friendBoard");
  const { isTranslated, formatFor } = useTimedWords();
  const { scan, listingId } = offer;
  const agedOnly = scan === null && !isTranslated("planetScan.reported");
  const localAge = relativeAge(useSiteFormatter(), offer.savedAt, now);
  const scannedWords = formatFor("planetScan.scannedUntil");
  const partnerWord = scan?.cropsUntil ? "partnerPrices" : "partnerStock";
  const sourceLine = !scan
    ? ps("reported", { age: localAge })
    : offer.source !== "partner" && scan.scannedAt && scan.cropsUntil
      ? ps("scannedUntil", {
          age: relativeAge(scannedWords, scan.scannedAt, now),
          time: clockTime(scannedWords, scan.cropsUntil),
        })
      : ps(partnerWord, { time: clockTime(formatFor(`planetScan.${partnerWord}`), offer.until) });
  const [copied, setCopied] = useState(false);
  const [reporting, setReporting] = useState(false);

  async function copy() {
    const done = await copyText(offer.starCode);
    setCopied(done);
    if (done) window.setTimeout(() => setCopied(false), COPIED_MS);
  }

  return (
    <li className="flex flex-col gap-1">
      <button
        type="button"
        onClick={copy}
        aria-label={fb("copy", { code: offer.starCode })}
        className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-ctl border border-line-strong bg-paper py-1.5 pr-2 pl-3.5 text-left transition-colors duration-150 hover:border-line-strong"
      >
        <span className="min-w-0 flex-1 font-display text-subhead leading-tight font-extrabold tracking-wide whitespace-nowrap tabular-nums max-[429px]:text-lead max-[429px]:tracking-normal">
          {offer.starCode}
        </span>
        <span
          className={cn(
            "inline-flex min-h-10 flex-none items-center gap-1.5 rounded-ctl px-3 font-display text-small font-extrabold max-[429px]:px-2.5",
            copied ? "bg-tag-positive text-tag-positive-ink" : "bg-action text-action-ink",
          )}
        >
          {copied ? (
            <Check aria-hidden className="size-4 max-[379px]:hidden" strokeWidth={3} />
          ) : (
            <Copy aria-hidden className="size-4 max-[379px]:hidden" strokeWidth={2.6} />
          )}
          {copied ? fb("copied") : t("copy")}
        </span>
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? fb("copied") : ""}
      </span>
      <span
        className={cn(
          "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 pl-1 text-fine text-muted",
          listingId !== null && "min-h-11",
        )}
      >
        <span className="whitespace-nowrap">{price}</span>
        <span className="min-w-0 truncate font-bold text-ink" title={offer.name || undefined}>
          {offer.name}
        </span>
        <span className="flex items-center gap-2 whitespace-nowrap">
          {agedOnly && <span>{localAge}</span>}
          {mine && <Status kind="added">{fb("mine")}</Status>}
          {admin && listingId !== null && (
            <ConfirmButton
              danger
              label={fb("remove")}
              confirmLabel={fb("removeYes")}
              cancelLabel={fb("keep")}
              onConfirm={() => onRemove(listingId)}
            />
          )}
          {!mine && listingId !== null && (
            <ReportButton
              listingId={listingId}
              controls={`report-${listingId}`}
              open={reporting}
              onToggle={() => setReporting(!reporting)}
            />
          )}
        </span>
      </span>
      {!agedOnly && (
        <span className="pl-1 text-fine text-muted tabular-nums">
          {sourceLine}
          {scan && scan.stockCount !== null && (
            <>
              <span aria-hidden> · </span>
              {ps(mine ? "ownStock" : "stock", { count: scan.stockCount })}
            </>
          )}
        </span>
      )}
      {reporting && listingId !== null && (
        <ReportForm
          id={`report-${listingId}`}
          listingId={listingId}
          onClose={() => setReporting(false)}
        />
      )}
    </li>
  );
}

export function GridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <ul aria-hidden className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: count }, (_, at) => (
        <li key={at} className="tile flex motion-safe:animate-pulse flex-col gap-2 p-2">
          <span className="aspect-square w-full rounded-ctl bg-panel-edge" />
          <span className="h-4 w-4/5 rounded-ctl bg-panel-edge" />
          <span className="h-3.5 w-1/2 rounded-ctl bg-panel-edge" />
        </li>
      ))}
    </ul>
  );
}

export function RowSkeleton({ count = 3 }: { count?: number }) {
  return (
    <ul aria-hidden className="grid gap-2.5 lg:grid-cols-3">
      {Array.from({ length: count }, (_, at) => (
        <li key={at} className="tile flex motion-safe:animate-pulse items-center gap-3 p-3">
          <span className="size-12 flex-none rounded-[0.875rem] bg-panel-edge" />
          <span className="flex flex-1 flex-col gap-2">
            <span className="h-4 w-2/3 rounded-ctl bg-panel-edge" />
            <span className="h-2 w-full rounded-ctl bg-panel-edge" />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function RemoveListing({
  onRemove,
  removing,
  saving,
}: {
  onRemove: (() => Promise<string | null>) | null;
  removing: boolean;
  saving: boolean;
}) {
  const t = useTranslations("marketBoard.own");
  const fb = useTranslations("friendBoard");
  const [problem, setProblem] = useState<string | null>(null);
  if (!onRemove) return null;
  return (
    <div className="flex flex-col items-center gap-1.5">
      {removing ? (
        <p role="status" className="min-h-11 content-center text-small font-bold text-muted">
          {t("removing")}
        </p>
      ) : (
        <ConfirmButton
          label={t("remove")}
          confirmLabel={fb("removeYes")}
          cancelLabel={fb("keep")}
          disabled={saving}
          danger
          onConfirm={() => {
            setProblem(null);
            void onRemove().then(setProblem);
          }}
        />
      )}
      {problem && <Notice tone="error">{problem}</Notice>}
    </div>
  );
}
