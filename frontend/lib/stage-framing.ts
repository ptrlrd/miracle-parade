export interface StageFraming {
  margin: number;
  turn: number;
  tilt: number;
}

export const PLAYER_FRAMING: StageFraming = { margin: 1.06, turn: 16, tilt: 4 };
export const NEIGHBOR_PHOTO_FRAMING: StageFraming = { ...PLAYER_FRAMING, margin: 1.3 };
export const NEIGHBOR_STUDIO_FRAMING: StageFraming = { margin: 1.1, turn: 5, tilt: 4 };
export const NEIGHBOR_STUDIO_CLOSENESS = 0.88;
