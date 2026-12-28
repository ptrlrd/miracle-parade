import { DOUGH, SHOP_TABLE, type ShopListing } from "@/lib/shop-listing";
import type { DataMention, DataTable } from "@/lib/data-tables";
import type { Entity, EntityRef, Localized } from "@/types/game-data";

export type SetKind = "furniture-set" | "outfit-set";

export interface SetTotal {
  currency: string;
  currencyKey: string;
  total: number;
  covered: number;
}

export interface SetTotals {
  totals: SetTotal[];
  unsold: number;
}

export function setTotals(pieces: readonly (readonly ShopListing[])[]): SetTotals {
  const byCurrency = new Map<string, SetTotal>();
  let unsold = 0;
  for (const listings of pieces) {
    if (listings.length === 0) unsold += 1;
    const cheapest = new Map<string, ShopListing>();
    for (const listing of listings) {
      const held = cheapest.get(listing.currencyKey);
      if (!held || listing.price < held.price) cheapest.set(listing.currencyKey, listing);
    }
    for (const [key, listing] of cheapest) {
      const held = byCurrency.get(key) ?? { currency: listing.currency, currencyKey: key, total: 0, covered: 0 };
      byCurrency.set(key, { ...held, total: held.total + listing.price, covered: held.covered + 1 });
    }
  }
  const totals = [...byCurrency.values()].sort(
    (a, b) => Number(b.currencyKey === DOUGH) - Number(a.currencyKey === DOUGH) || b.covered - a.covered,
  );
  return { totals, unsold };
}

const BOX_SECTION = "box-contents";
const SOURCE_LABELS: ReadonlySet<string> = new Set(["Obtained from", "How to get"]);

export interface SetSource {
  key: string;
  count: number;
  label: Localized;
  box?: string;
}

export function piecesBySource(
  pieces: readonly Entity[],
  mentions: ReadonlyMap<string, readonly DataMention[]>,
): SetSource[] {
  const found = new Map<string, SetSource>();
  for (const piece of pieces) {
    const box = (mentions.get(piece.id) ?? [])
      .filter((mention) => mention.key === SHOP_TABLE && mention.section.id === BOX_SECTION)
      .flatMap((mention) => mention.rows)
      .flatMap((row) => (Array.isArray(row.box) ? row.box : []))
      .find((item) => item.ref);
    const label = box?.name ?? piece.extra?.find((row) => SOURCE_LABELS.has(row.label.eng ?? ""))?.value;
    if (!label) continue;
    const key = box?.ref ?? plainName(label.eng);
    const held = found.get(key);
    found.set(key, { key, label, count: (held?.count ?? 0) + 1, ...(box?.ref ? { box: box.ref } : {}) });
  }
  return [...found.values()].sort((a, b) => b.count - a.count);
}

function plainName(name: string | undefined): string {
  return (name ?? "").trim().toLowerCase();
}

export function setPage(
  sets: readonly Entity[],
  kind: SetKind,
  englishName: string | undefined,
  alone: boolean,
): Entity | undefined {
  const candidates = sets.filter((set) => set.kind === kind);
  const wanted = plainName(englishName);
  const named = wanted
    ? candidates.find((set) => plainName(set.name.eng) === wanted)
    : undefined;
  return named ?? (alone && candidates.length === 1 ? candidates[0] : undefined);
}

export function completeSetPieces(
  own: readonly EntityRef[],
  table: DataTable | null,
  englishName: string | undefined,
): EntityRef[] {
  const wanted = plainName(englishName);
  const row = wanted
    ? table?.sections
        .flatMap((section) => section.rows)
        .find((candidate) => {
          const named = candidate.set;
          return (
            typeof named === "object" &&
            named !== null &&
            !Array.isArray(named) &&
            plainName(named.eng) === wanted
          );
        })
    : undefined;
  const listed = Array.isArray(row?.pieces) ? row.pieces : [];
  const known = new Set(own.map((piece) => piece.id));
  const extra = listed.flatMap((item) => {
    if (!item.ref || known.has(item.ref)) return [];
    known.add(item.ref);
    return [{ kind: item.ref.split(".")[0] as EntityRef["kind"], id: item.ref }];
  });
  return [...own, ...extra];
}
