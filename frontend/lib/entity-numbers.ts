import { itemNumber } from "@/lib/search-index";

export interface EntityNumbers {
  itemId: string | null;
  collectionNo: number | null;
}

export function entityNumbers(entity: { id: string; catalogNo?: number }): EntityNumbers {
  const catalogNo = entity.catalogNo;
  return {
    itemId: itemNumber(entity.id),
    collectionNo: typeof catalogNo === "number" && Number.isInteger(catalogNo) && catalogNo > 0 ? catalogNo : null,
  };
}
