"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { Notice } from "@/app/components/contribute/shared";
import Modal from "@/app/components/shell/Modal";
import { useShellStrings } from "@/app/components/shell/strings";
import { RowSkeleton, StarCodeRow, type PlanetOffer } from "@/app/components/tools/MarketParts";
import { ScanCredit } from "@/app/components/tools/ScanCredit";
import type { MarketOffers } from "@/app/components/tools/use-market-offers";
import { Button, IconTile } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import type { EntityKind } from "@/types/game-data";

export const SHEET_FRAME =
  "on-sheet flex max-h-[92dvh] w-full flex-col rounded-t-panel border border-b-0 border-line bg-sheet text-ink shadow-pop sm:max-h-[86dvh] sm:max-w-[34rem] sm:rounded-panel sm:border-b";

export function SheetClose({ onClose }: { onClose: () => void }) {
  const s = useShellStrings();
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label={s.close}
      className="inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-ctl bg-panel text-ink transition-colors duration-150 hover:bg-panel-edge"
    >
      <X aria-hidden className="size-5" strokeWidth={2.8} />
    </button>
  );
}

export function MarketItemSheet({
  name,
  art,
  href,
  price,
  count,
  listed,
  offerPrice,
  now,
  ownId,
  ownCode,
  admin,
  onRemove,
  onClose,
  empty,
  failed,
}: {
  name: string;
  art?: { id: string; kind: EntityKind; icon?: string };
  href?: string;
  price: ReactNode;
  count: string;
  listed: MarketOffers;
  offerPrice: (offer: PlanetOffer) => ReactNode;
  now: number | null;
  ownId: string | null;
  ownCode: string | null;
  admin: boolean;
  onRemove: (listingId: string) => void;
  onClose: () => void;
  empty: ReactNode;
  failed: string;
}) {
  const t = useTranslations("marketBoard.sheet");
  const fb = useTranslations("friendBoard");
  const { offers, state, retrying } = listed;
  const left = listed.planets - offers.length;
  const scanned = offers.find((offer) => offer.source === "partner");
  const rows = useRef<HTMLUListElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const again = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const askedAfter = useRef<string | null>(null);

  useEffect(() => {
    const last = askedAfter.current;
    if (last === null || state === "loading") return;
    askedAfter.current = null;
    const focused = document.activeElement;
    const ours = [null, document.body, body.current, more.current, again.current];
    if (!ours.includes(focused as HTMLElement | null)) return;
    const buttons = [...(rows.current?.querySelectorAll<HTMLButtonElement>(":scope > li > button") ?? [])];
    const added = buttons[offers.findIndex((offer) => offer.starCode === last) + 1];
    (added ?? more.current ?? again.current ?? buttons.at(-1) ?? body.current)?.focus();
  }, [offers, state]);

  const showMore = () => {
    if (state === "loading" || !listed.more) return;
    askedAfter.current = offers.at(-1)?.starCode ?? null;
    listed.more();
  };
  const tryAgain = () => {
    if (state === "loading") return;
    askedAfter.current = offers.at(-1)?.starCode ?? "";
    listed.retry();
  };
  return (
    <Modal onClose={onClose} label={name} className="items-end justify-center sm:items-center sm:p-6">
      <div className={SHEET_FRAME}>
        <header className="flex items-start gap-3 p-3.5 pb-3 sm:p-5 sm:pb-3.5">
          <IconTile entity={art} size="lg" />
          <div className="min-w-0 flex-1">
            <h2 className="text-headline leading-tight break-words">{name}</h2>
            <div className="mt-0.5 text-small">{price}</div>
            <p className="text-fine text-muted">{count}</p>
          </div>
          <SheetClose onClose={onClose} />
        </header>
        <div ref={body} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] outline-none sm:px-5 sm:pb-5">
          {offers.length === 0 ? (
            state === "loading" ? (
              <RowSkeleton />
            ) : (
              state === "ready" && empty
            )
          ) : (
            <ul ref={rows} className="flex flex-col gap-3">
              {offers.map((offer) => (
                <StarCodeRow
                  key={offer.starCode}
                  offer={offer}
                  price={offerPrice(offer)}
                  now={now}
                  mine={
                    offer.listingId === null ? offer.starCode === ownCode : offer.listingId === ownId
                  }
                  admin={admin}
                  onRemove={onRemove}
                />
              ))}
            </ul>
          )}
          {(state === "failed" || retrying) && (
            <div className="mt-3 flex flex-col items-start gap-2.5">
              {!retrying && <Notice tone="error">{failed}</Notice>}
              <Button
                ref={again}
                variant="secondary"
                onClick={tryAgain}
                aria-disabled={retrying}
                className="aria-disabled:cursor-not-allowed aria-disabled:opacity-55"
              >
                {fb("retry")}
              </Button>
            </div>
          )}
          {listed.more && offers.length > 0 && state !== "failed" && !retrying && (
            <Button
              ref={more}
              variant="secondary"
              onClick={showMore}
              aria-disabled={state === "loading"}
              className="mt-3 w-full aria-disabled:cursor-not-allowed aria-disabled:opacity-55"
            >
              {t("more")}
            </Button>
          )}
          {!listed.more && state === "ready" && left > 0 && offers.length > 0 && (
            <p className="mt-3 text-fine text-muted">
              {t("first", { shown: offers.length, count: listed.planets })}
            </p>
          )}
          {offers.some((offer) => offer.scan !== null) && (
            <ScanCredit checkedAt={scanned?.savedAt ?? null} now={now} className="mt-3" />
          )}
          {href && (
            <p className="mt-4 text-small">
              <Link href={href} className="link">
                {t("page", { name })}
              </Link>
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
