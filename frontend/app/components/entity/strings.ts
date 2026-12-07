import { useMessages } from "next-intl";
import type { Messages } from "@/i18n/messages";

export type DetailStrings = Messages["detail"] & {
  furnitureCategory: Messages["furnitureCategory"];
  clothingCategory: Messages["clothingCategory"];
};

export function detailStrings(messages: Messages): DetailStrings {
  return {
    ...messages.detail,
    furnitureCategory: messages.furnitureCategory,
    clothingCategory: messages.clothingCategory,
  };
}

export function useDetailStrings(): DetailStrings {
  return detailStrings(useMessages() as Messages);
}
