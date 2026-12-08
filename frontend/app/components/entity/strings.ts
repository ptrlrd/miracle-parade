import { useMessages } from "next-intl";
import type { Messages } from "@/i18n/messages";

export type DetailStrings = Messages["detail"] & {
  furnitureCategory: Messages["furnitureCategory"];
  clothingCategory: Messages["clothingCategory"];
  itemCategory: Messages["itemCategory"];
};

export function detailStrings(messages: Messages): DetailStrings {
  return {
    ...messages.detail,
    furnitureCategory: messages.furnitureCategory,
    clothingCategory: messages.clothingCategory,
    itemCategory: messages.itemCategory,
  };
}

export function useDetailStrings(): DetailStrings {
  return detailStrings(useMessages() as Messages);
}
