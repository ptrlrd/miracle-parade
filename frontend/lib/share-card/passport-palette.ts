export const PASSPORT_TOKENS = {
  "backdrop-deep": "#2f6b72",
  "backdrop-mid": "#4b8f8d",
  "backdrop-light": "#8cbfb5",
  "backdrop-warm": "#9fc79b",
  "backdrop-sky": "#7fb4c4",
  "backdrop-ground": "#2c5b52",
  "panel-fill": "rgba(23, 60, 68, 0.84)",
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
  "footer-fill": "rgba(14, 38, 44, 0.55)",
  "portrait-fill": "#2a4d55",
  "coin": "#f4c24a",
  "coin-edge": "#b98424",
  "blob-light": "rgba(197, 230, 216, 0.67)",
  "blob-light-clear": "rgba(197, 230, 216, 0)",
  "blob-gold": "rgba(232, 220, 154, 0.53)",
  "blob-gold-clear": "rgba(232, 220, 154, 0)",
  "blob-blue": "rgba(93, 156, 192, 0.53)",
  "blob-blue-clear": "rgba(93, 156, 192, 0)",
  "blob-leaf": "rgba(127, 191, 122, 0.53)",
  "blob-leaf-clear": "rgba(127, 191, 122, 0)",
  "shade": "rgba(14, 38, 44, 0.6)",
  "shade-clear": "rgba(14, 38, 44, 0)",
} as const;

export type PassportToken = keyof typeof PASSPORT_TOKENS;

export function tint(name: PassportToken): string {
  return PASSPORT_TOKENS[name];
}
