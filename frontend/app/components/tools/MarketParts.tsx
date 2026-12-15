"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Check, Copy, type LucideIcon } from "lucide-react";
import { ConfirmButton, copyText } from "@/app/components/tools/FriendBoard";
import { ReportButton, ReportForm } from "@/app/components/tools/MarketReport";
import { Status } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { meterPosition } from "@/lib/market-board";

const COPIED_MS = 2000;

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  name?: string;
  icon?: LucideIcon;
}

export function Segmented<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  className,
}: {
  legend: string;
  name: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <fieldset
      className={cn(
        "grid min-w-0 auto-cols-fr grid-flow-col gap-1 overflow-x-auto rounded-[1.125rem] border-2 border-line bg-chip p-1 [scrollbar-width:none]",
        className,
      )}
    >
      <legend className="sr-only">{legend}</legend>
      {options.map((option) => {
        const Icon = option.icon;
        return (
          <label
            key={option.value}
            title={option.name}
            className={cn(
              "flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[0.75rem] px-1.5 py-1 text-center font-display text-small leading-[1.1] font-extrabold text-ink transition-colors duration-150",
              "has-[:checked]:bg-action has-[:checked]:text-action-ink",
              "has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              aria-label={option.name}
              autoComplete="off"
              className="sr-only"
            />
            {Icon && <Icon aria-hidden className="size-4 flex-none" strokeWidth={2.6} />}
            <span className="break-keep">{option.label}</span>
          </label>
        );
      })}
    </fieldset>
  );
}

export function RangeMeter({ price, min, max }: { price: number; min: number; max: number }) {
  const at = meterPosition(price, min, max) * 100;
  return (
    <span aria-hidden className="relative block h-2 w-full rounded-full bg-panel-edge">
      <span
        className="absolute inset-y-0 left-0 rounded-full bg-action"
        style={{ width: `${at}%` }}
      />
      <span
        className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-paper bg-action"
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

export interface PlanetOffer {
  listingId: string;
  starCode: string;
  name: string;
  savedAt: string;
  price: number | null;
}

export function StarCodeRow({
  offer,
  price,
  age,
  mine,
  admin,
  onRemove,
}: {
  offer: PlanetOffer;
  price: ReactNode;
  age: string;
  mine: boolean;
  admin: boolean;
  onRemove: (listingId: string) => void;
}) {
  const t = useTranslations("marketBoard.sheet");
  const fb = useTranslations("friendBoard");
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
        className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-ctl border-2 border-line bg-paper py-1.5 pr-2 pl-3.5 text-left transition-colors duration-150 hover:border-line-strong"
      >
        <span className="min-w-0 flex-1 font-display text-subhead leading-tight font-extrabold tracking-wide break-all tabular-nums">
          {offer.starCode}
        </span>
        <span
          className={cn(
            "inline-flex min-h-10 flex-none items-center gap-1.5 rounded-full px-3 font-display text-small font-extrabold",
            copied ? "bg-tag-positive text-tag-positive-ink" : "bg-action text-action-ink",
          )}
        >
          {copied ? (
            <Check aria-hidden className="size-4" strokeWidth={3} />
          ) : (
            <Copy aria-hidden className="size-4" strokeWidth={2.6} />
          )}
          {copied ? fb("copied") : t("copy")}
        </span>
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? fb("copied") : ""}
      </span>
      <span className="grid min-h-11 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 pl-1 text-fine text-muted">
        <span className="whitespace-nowrap">{price}</span>
        <span className="min-w-0 truncate font-bold text-ink" title={offer.name || undefined}>
          {offer.name}
        </span>
        <span className="flex items-center gap-2 whitespace-nowrap">
          <span>{age}</span>
          {mine && <Status kind="added">{fb("mine")}</Status>}
          {admin && (
            <ConfirmButton
              danger
              label={fb("remove")}
              confirmLabel={fb("removeYes")}
              cancelLabel={fb("keep")}
              onConfirm={() => onRemove(offer.listingId)}
            />
          )}
          {!mine && (
            <ReportButton
              listingId={offer.listingId}
              controls={`report-${offer.listingId}`}
              open={reporting}
              onToggle={() => setReporting(!reporting)}
            />
          )}
        </span>
      </span>
      {reporting && (
        <ReportForm
          id={`report-${offer.listingId}`}
          listingId={offer.listingId}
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
          <span className="h-4 w-4/5 rounded-full bg-panel-edge" />
          <span className="h-3.5 w-1/2 rounded-full bg-panel-edge" />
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
            <span className="h-4 w-2/3 rounded-full bg-panel-edge" />
            <span className="h-2 w-full rounded-full bg-panel-edge" />
          </span>
        </li>
      ))}
    </ul>
  );
}
