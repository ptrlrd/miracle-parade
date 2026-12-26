const SPARE_ROOM = 2;

export function isCut(total: number, cutoff: number): boolean {
  return total > cutoff + SPARE_ROOM;
}

export function groupShares(sizes: readonly number[], cutoff: number): number[] {
  if (!isCut(sizes.reduce((sum, size) => sum + size, 0), cutoff)) return [...sizes];
  const shares = sizes.map((size) => Math.min(size, 1));
  let left = cutoff - shares.reduce((sum, share) => sum + share, 0);
  while (left > 0) {
    let gave = false;
    for (let at = 0; at < sizes.length && left > 0; at += 1) {
      if (shares[at] >= sizes[at]) continue;
      shares[at] += 1;
      left -= 1;
      gave = true;
    }
    if (!gave) break;
  }
  return shares;
}
