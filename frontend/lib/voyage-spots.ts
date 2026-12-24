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
  "hexia-h83": {
    9: [0.699, 0.618],
    10: [0.428, 0.418],
    97: [0.543, 0.381],
    21: [0.669, 0.457],
    67: [0.256, 0.477],
    24: [0.189, 0.574],
    28: [0.542, 0.559],
    125: [0.31, 0.731],
    87: [0.474, 0.736],
    31: [0.244, 0.344],
    16: [0.722, 0.24],
    117: [0.638, 0.784],
  },
  "taffeh-t31": {
    94: [0.336, 0.273],
    121: [0.227, 0.41],
    35: [0.289, 0.524],
    42: [0.203, 0.578],
    75: [0.685, 0.683],
    89: [0.52, 0.44],
    47: [0.468, 0.258],
    129: [0.653, 0.492],
    38: [0.627, 0.253],
    33: [0.465, 0.612],
    41: [0.665, 0.361],
    51: [0.413, 0.534],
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
