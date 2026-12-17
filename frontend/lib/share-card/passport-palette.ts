export const PASSPORT_TOKENS = {
  "backdrop-mid": "#4b8f8d",
  "backdrop-sky": "#7fb4c4",
  "backdrop-ground": "#2c5b52",
  "panel-fill": "#1f4a51",
  "panel-edge": "rgba(220, 240, 236, 0.22)",
  "tile-fill": "rgba(255, 255, 255, 0.075)",
  "tile-edge": "rgba(255, 255, 255, 0.14)",
  "chip-fill": "rgba(255, 255, 255, 0.1)",
  "rule": "rgba(255, 255, 255, 0.2)",
  "gold": "#f2c46d",
  "gold-soft": "rgba(242, 196, 109, 0.7)",
  "ink": "#ffffff",
  "ink-soft": "#d6e6e2",
  "ink-faint": "#a9c6c2",
  "portrait-fill": "#2a4d55",
  "coin": "#f4c24a",
  "coin-edge": "#b98424",
  "blob-gold": "rgba(232, 220, 154, 0.53)",
  "blob-gold-clear": "rgba(232, 220, 154, 0)",
} as const;

export type PassportToken = keyof typeof PASSPORT_TOKENS;

export function tint(name: PassportToken): string {
  return PASSPORT_TOKENS[name];
}
