import type { ReactNode } from "react";
import type { Locale } from "@/i18n/locales";
import type { DataSection, DataTable } from "@/lib/data-tables";
import type { Entity } from "@/types/game-data";

export interface DataVisualProps {
  table: DataTable;
  section: DataSection;
  locale: Locale;
  lookup: (id: string) => Entity | undefined;
}

export interface DataVisual {
  sections: readonly string[];
  View: (props: DataVisualProps) => Promise<ReactNode>;
}
