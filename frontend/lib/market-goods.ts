import {
  MAX_MARKET_GOODS,
  type MarketDraft,
  type MarketGood,
} from "@/lib/market-board";

export interface GoodsShelf {
  shelf: string;
  perDay?: number;
  goods: MarketGood[];
}

export function groupGoodsByShelf(goods: readonly MarketGood[]): GoodsShelf[] {
  const shelves = new Map<string, GoodsShelf>();
  for (const good of goods) {
    const held = shelves.get(good.shelf);
    if (held) held.goods.push(good);
    else shelves.set(good.shelf, { shelf: good.shelf, perDay: good.perDay, goods: [good] });
  }
  return [...shelves.values()];
}

export function fixedPrice(good: MarketGood): string {
  return good.price ? String(good.price) : "";
}

export function hasCustomPrice(draft: MarketDraft, good: MarketGood): boolean {
  const typed = (draft.goodPrices[good.id] ?? "").trim();
  return typed !== "" && typed !== fixedPrice(good);
}

export function customPriceIds(draft: MarketDraft, goods: readonly MarketGood[]): Set<string> {
  const byId = new Map(goods.map((good) => [good.id, good]));
  return new Set(
    draft.goods.filter((id) => {
      const good = byId.get(id);
      return good !== undefined && hasCustomPrice(draft, good);
    }),
  );
}

export function toggleGood(draft: MarketDraft, good: MarketGood): MarketDraft {
  if (draft.goods.includes(good.id)) {
    const goodPrices = { ...draft.goodPrices };
    delete goodPrices[good.id];
    return { ...draft, goods: draft.goods.filter((id) => id !== good.id), goodPrices };
  }
  if (draft.goods.length >= MAX_MARKET_GOODS) return draft;
  return {
    ...draft,
    goods: [...draft.goods, good.id],
    goodPrices: { ...draft.goodPrices, [good.id]: fixedPrice(good) },
  };
}

export function setCustomPrice(draft: MarketDraft, good: MarketGood, typed: string): MarketDraft {
  const value = typed.replace(/\D/g, "").slice(0, 7);
  return { ...draft, goodPrices: { ...draft.goodPrices, [good.id]: value } };
}

export function resetPrice(draft: MarketDraft, good: MarketGood): MarketDraft {
  return { ...draft, goodPrices: { ...draft.goodPrices, [good.id]: fixedPrice(good) } };
}
