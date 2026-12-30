"use client";

import { useTranslations } from "next-intl";
import type { MenuEntry, MenuGroup, MenuNames } from "./menu-groups";

export function useMenuLabels(names: MenuNames) {
  const t = useTranslations("nav");
  return {
    entryLabel: (entry: MenuEntry): string => (entry.tool ? (names.tools[entry.tool] ?? "") : t(entry.section)),
    groupLabel: ({ key }: MenuGroup): string => {
      if (key === "plan" || key === "players") return names[key];
      return key === "neighbors" ? t("neighbors") : t(`groups.${key}`);
    },
  };
}
