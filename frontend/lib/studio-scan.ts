import { clothingNumber, type CharacterManifest, type CharacterPiece } from "./character";

export interface ScannedPiece {
  ref: string;
  sure: boolean;
}

export interface ScanRow {
  ref: string;
  sure: boolean;
  piece: CharacterPiece | null;
  slot: string | null;
  checked: boolean;
}

export function scanRows(manifest: CharacterManifest, found: readonly ScannedPiece[]): ScanRow[] {
  const seen = new Set<string>();
  const rows: ScanRow[] = [];
  for (const entry of found) {
    if (seen.has(entry.ref)) continue;
    seen.add(entry.ref);
    const id = clothingNumber(entry.ref);
    const piece = id === null ? null : (manifest.pieces[String(id)] ?? null);
    rows.push({
      ref: entry.ref,
      sure: entry.sure,
      piece,
      slot: piece?.slot ?? null,
      checked: entry.sure && piece !== null,
    });
  }
  return rows;
}

export function checkedRefs(rows: readonly ScanRow[]): Set<string> {
  return new Set(rows.filter((row) => row.checked).map((row) => row.ref));
}

export function piecesToWear(rows: readonly ScanRow[], checked: ReadonlySet<string>): CharacterPiece[] {
  const bySlot = new Map<string, CharacterPiece>();
  for (const row of rows) {
    if (!row.piece || !checked.has(row.ref)) continue;
    bySlot.delete(row.piece.slot);
    bySlot.set(row.piece.slot, row.piece);
  }
  return [...bySlot.values()];
}
