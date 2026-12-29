import type { Islet } from "@/types/game-data";

export const ISLET_CHESTS = ["chest", "rare-chest"] as const;
export type IsletChest = (typeof ISLET_CHESTS)[number];

type Marks = Readonly<Record<string, unknown>>;

export function isletChestKey(isletId: string, chest: IsletChest): string {
  return `${isletId}:${chest}`;
}

export function tracksChests(islet: Pick<Islet, "type">): boolean {
  return islet.type !== "encounter";
}

export function chestsDone(isletId: string, marks: Marks): boolean {
  return ISLET_CHESTS.every((chest) => isletChestKey(isletId, chest) in marks);
}

export function chestCount(isletIds: readonly string[], chest: IsletChest, marks: Marks): number {
  return isletIds.filter((id) => isletChestKey(id, chest) in marks).length;
}

export interface ChestView {
  marks: Marks | null;
  kept: readonly string[];
}

export const NO_CHEST_VIEW: ChestView = { marks: null, kept: [] };

export function nextChestView(
  view: ChestView,
  marks: Marks | null,
  isletIds: readonly string[],
  tickedHere: (key: string) => boolean,
): ChestView {
  if (marks === null) return NO_CHEST_VIEW;
  const before = view.marks;
  if (before === null) return { marks, kept: [] };
  const ticked = isletIds.filter(
    (id) =>
      !view.kept.includes(id) &&
      chestsDone(id, marks) &&
      !chestsDone(id, before) &&
      ISLET_CHESTS.some((chest) => tickedHere(isletChestKey(id, chest))),
  );
  return { marks, kept: ticked.length > 0 ? [...view.kept, ...ticked] : view.kept };
}

export function leftToOpen(isletId: string, view: ChestView): boolean {
  return view.marks === null || view.kept.includes(isletId) || !chestsDone(isletId, view.marks);
}
