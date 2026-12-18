export type VoyageSpots = Record<number, [number, number]>;

export const VOYAGE_SPOTS: Record<string, VoyageSpots> = {
  "season-of-snowfall-h84": {
    3: [0.3791, 0.7707],
    23: [0.474, 0.4448],
    26: [0.5425, 0.717],
    29: [0.2447, 0.6578],
    30: [0.4805, 0.8629],
    37: [0.6983, 0.7427],
    65: [0.3831, 0.595],
    86: [0.2092, 0.5498],
    88: [0.5779, 0.3228],
    104: [0.6574, 0.4607],
    116: [0.6709, 0.595],
    124: [0.8208, 0.6548],
  },
};

export function voyageSpot(
  zoneId: string,
  isletId: unknown,
): [number, number] | null {
  return typeof isletId === "number"
    ? (VOYAGE_SPOTS[zoneId]?.[isletId] ?? null)
    : null;
}

export function hasMeasuredSpots(zoneId: string): boolean {
  return Object.hasOwn(VOYAGE_SPOTS, zoneId);
}
