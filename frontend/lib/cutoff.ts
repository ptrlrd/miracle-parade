const SPARE_ROOM = 2;

export function isCut(total: number, cutoff: number): boolean {
  return total > cutoff + SPARE_ROOM;
}
