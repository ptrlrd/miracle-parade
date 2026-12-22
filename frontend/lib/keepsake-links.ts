import type { LoadedSection } from "@/lib/data-blocks";

export const KEEPSAKE_ANCHOR = "data-neighbor-keepsakes";

export function keepsakeSectionRows(section: LoadedSection): LoadedSection {
  const at = section.columns.findIndex((column) => column.key === "neighbor");
  if (at < 0) return section;
  const rows = section.rows.map((row) =>
    row.map((cell, column) =>
      column === at && Array.isArray(cell)
        ? cell.map((item) => (item.href ? { ...item, href: `${item.href}#${KEEPSAKE_ANCHOR}` } : item))
        : cell,
    ),
  );
  return { ...section, rows };
}
