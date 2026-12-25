"use client";

import { memo } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { pieceHref } from "@/app/components/blueprints/BlueprintParts";
import { QuantityStepper } from "@/app/components/tools/calculator-parts";
import { IconTile } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import type { ChecklistPiece } from "@/lib/checklists";
import { cn } from "@/lib/cn";
import type { MaterialCatalog } from "@/lib/crafting";
import type { PieceFact, PieceShop } from "@/lib/piece-facts";
import { artSource } from "@/lib/placeholder-art";
import type { IndexEntry } from "@/lib/search-index";

export interface ChecklistRowItemProps {
  piece: ChecklistPiece;
  have: number;
  fact: PieceFact | undefined;
  factsKnown: boolean;
  materials: MaterialCatalog;
  entry: IndexEntry | undefined;
  gone: boolean;
  found: boolean;
  onHave: (ref: string, count: number) => void;
  onTick: (ref: string, ticked: boolean) => void;
}

export const ChecklistRowItem = memo(function ChecklistRowItem({
  piece,
  have,
  fact,
  factsKnown,
  materials,
  entry,
  gone,
  found,
  onHave,
  onTick,
}: ChecklistRowItemProps) {
  const t = useTranslations("checklists");
  const name = entry?.name || piece.name || t("noName");
  const missing = piece.qty - have;
  const done = missing === 0;
  return (
    <li
      data-piece={piece.ref}
      className="grid grid-cols-[3rem_minmax(0,1fr)_2.75rem] items-start gap-x-3 border-b border-line py-2.5 last:border-b-0"
    >
      <IconTile
        entity={entry ? artSource(entry) : undefined}
        size="md"
        className={cn("transition-opacity duration-150", done && "opacity-55")}
      />
      <div className={cn("flex min-w-0 flex-col gap-1", done && "text-muted")}>
        <p className="leading-tight font-extrabold [overflow-wrap:anywhere]">
          {entry ? (
            <Link href={pieceHref(entry)} className="link">
              {name}
            </Link>
          ) : (
            name
          )}
        </p>
        {factsKnown && <WayToGet fact={fact} count={done ? piece.qty : missing} materials={materials} />}
        {gone && <p className="text-fine text-muted">{t("pieceGone")}</p>}
        {found && !done && <p className="text-fine text-muted">{t("found")}</p>}
        {piece.qty > 1 && (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-small font-bold text-ink tabular-nums">
            <QuantityStepper
              touch
              min={0}
              max={piece.qty}
              value={have}
              onChange={(count) => onHave(piece.ref, count)}
              labels={{ less: t("less", { name }), more: t("more", { name }), amount: t("amount", { name }) }}
            />
            {t("ofNeed", { need: piece.qty })}
          </span>
        )}
      </div>
      <label className="inline-flex size-11 cursor-pointer items-center justify-center">
        <input
          type="checkbox"
          checked={done}
          aria-label={t("tick", { need: piece.qty, name })}
          onChange={(event) => onTick(piece.ref, event.target.checked)}
          className="size-6 cursor-pointer accent-[var(--action)]"
        />
      </label>
    </li>
  );
});

function WayToGet({
  fact,
  count,
  materials,
}: {
  fact: PieceFact | undefined;
  count: number;
  materials: MaterialCatalog;
}) {
  const t = useTranslations("checklists");
  const format = useSiteFormatter();
  const together = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(" · ");
  const price = (offer: PieceShop) => ({
    shop: offer.shop,
    price: format.number(offer.price),
    currency: offer.currency,
  });
  const alsoSold = (offers: readonly PieceShop[]) =>
    offers.map((offer) => together(t("alsoSold", price(offer)), offer.limited && t("limited")));
  const lines: string[] = [];
  if (fact?.craft) {
    const batches = Math.ceil(count / fact.craft.makes);
    const parts = fact.craft.parts
      .map((part) => `${materials.get(part.key)?.name ?? ""} ×${format.number(part.qty * batches)}`)
      .join(", ");
    lines.push(together(parts, fact.station));
    if (fact.card) lines.push(t("cardFrom", { source: fact.card }));
    lines.push(...alsoSold(fact.shops ?? []));
  } else if (fact?.shops?.length) {
    const [first, ...rest] = fact.shops;
    lines.push(together(t("priceEach", price(first)), first.limited && t("limited")), ...alsoSold(rest));
  } else if (fact?.other?.length) {
    lines.push(together(...fact.other));
  } else if (fact?.grown) {
    lines.push(t("sourceLine", { ...fact.grown }));
  } else {
    lines.push(t("noSourceLine"));
  }
  return (
    <p className="flex flex-col text-fine text-muted">
      {lines.map((line) => (
        <span key={line} className="[overflow-wrap:anywhere]">
          {line}
        </span>
      ))}
    </p>
  );
}
