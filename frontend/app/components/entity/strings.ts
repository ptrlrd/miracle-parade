import type { Locale } from "@/i18n/locales";
import { messagesFor, type Messages } from "@/i18n/messages";

export type DetailStrings = Messages["detail"] & {
  furnitureCategory: Messages["furnitureCategory"];
  clothingCategory: Messages["clothingCategory"];
};

export function detailStrings(locale: Locale): DetailStrings {
  const messages = messagesFor(locale);
  return { ...messages.detail, furnitureCategory: messages.furnitureCategory,
    clothingCategory: messages.clothingCategory,
  };
}
