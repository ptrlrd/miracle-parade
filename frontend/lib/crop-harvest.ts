import { CROP_GRADES_TABLE } from "@/lib/crop-seeds";
import type { DataCell, DataTable } from "@/lib/data-tables";

const CROPS_SECTION = "crops";
const plain = (text: string | undefined) => (text ?? "").trim().toLowerCase();
const counted = (cell: DataCell | undefined): number | null => (typeof cell === "number" && cell > 0 ? cell : null);

export interface CropHarvest {
  days: number | null;
  harvests: number | null;
}

export function cropHarvest(table: DataTable | null, englishCrop: string | undefined): CropHarvest {
  const wanted = plain(englishCrop);
  const row = table?.sections
    .find((section) => section.id === CROPS_SECTION)
    ?.rows.find(({ crop }) => {
      const name = typeof crop === "object" && crop !== null && !Array.isArray(crop) ? crop.eng : crop;
      return wanted !== "" && typeof name === "string" && plain(name) === wanted;
    });
  return { days: counted(row?.days_to_harvest), harvests: counted(row?.harvests) };
}
