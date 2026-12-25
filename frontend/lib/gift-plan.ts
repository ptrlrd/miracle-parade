import { hasGiftData, type GiftNeighbor } from "@/lib/gift-tastes";

export const GIFT_PLAN_MODE = { param: "doing", value: "gifting" } as const;
export const GIFT_PLAN_HREF = `/neighbors?${GIFT_PLAN_MODE.param}=${GIFT_PLAN_MODE.value}`;

export interface PlanNeighbor extends GiftNeighbor {
  slug: string;
}

export type PlanGroupKey = "yours" | "notFound" | "everyone";

export interface PlanGroup {
  key: PlanGroupKey;
  neighbors: PlanNeighbor[];
}

export interface GiftProgress {
  done: number;
  total: number | null;
  all: boolean;
}

export function giftAnchor(slug: string): string {
  return `gift-${slug}`;
}

export function giftPlanHref(slug: string): string {
  return `${GIFT_PLAN_HREF}#${giftAnchor(slug)}`;
}

export function giftTickId(id: string): string {
  return `gift:${id}`;
}

export function giftOrder(neighbors: readonly PlanNeighbor[], doneAtOpen: readonly string[]): PlanNeighbor[] {
  const rank = (neighbor: PlanNeighbor) =>
    hasGiftData(neighbor) ? Number(doneAtOpen.includes(giftTickId(neighbor.id))) : 2;
  return neighbors
    .map((neighbor, at) => ({ neighbor, at }))
    .sort((a, b) => rank(a.neighbor) - rank(b.neighbor) || a.at - b.at)
    .map(({ neighbor }) => neighbor);
}

export function giftGroups(
  ordered: readonly PlanNeighbor[],
  isFound: (id: string) => boolean,
  { split, onlyFound }: { split: boolean; onlyFound: boolean },
): PlanGroup[] {
  if (!split) return ordered.length > 0 ? [{ key: "everyone", neighbors: [...ordered] }] : [];
  const groups: PlanGroup[] = [
    { key: "yours", neighbors: ordered.filter(({ id }) => isFound(id)) },
    ...(onlyFound ? [] : [{ key: "notFound" as const, neighbors: ordered.filter(({ id }) => !isFound(id)) }]),
  ];
  return groups.filter((group) => group.neighbors.length > 0);
}

export function giftProgress(
  neighbors: readonly PlanNeighbor[],
  done: readonly string[],
  isFound: ((id: string) => boolean) | null,
): GiftProgress {
  const giftable = neighbors.filter(hasGiftData);
  const counted = isFound ? giftable.filter(({ id }) => isFound(id)) : giftable;
  const ticked = counted.filter(({ id }) => done.includes(giftTickId(id))).length;
  return {
    done: ticked,
    total: isFound ? counted.length : null,
    all: counted.length > 0 && ticked === counted.length,
  };
}
