import { tint } from "./passport-palette";

export const CARD_THEMES = ["classic", "sunset", "night", "starsea", "paper"] as const;

export type CardThemeId = (typeof CARD_THEMES)[number];

export const DEFAULT_CARD_THEME: CardThemeId = "classic";

export function cardThemeId(value: unknown): CardThemeId {
  return (CARD_THEMES as readonly unknown[]).includes(value) ? (value as CardThemeId) : DEFAULT_CARD_THEME;
}

export interface CardColors {
  panel: string;
  edge: string;
  ink: string;
  inkSoft: string;
  inkFaint: string;
  gold: string;
  goldSoft: string;
  rule: string;
  tileFill: string;
  tileEdge: string;
  chipFill: string;
  portraitFill: string;
  coin: string;
  coinEdge: string;
}

export interface CardTheme {
  id: CardThemeId;
  colors: CardColors;
  stops: string[];
  scrim: string | null;
  tones: { color: string; alpha: number; aboveScrim?: boolean }[];
}

const CLASSIC: CardColors = {
  panel: tint("panel-fill"),
  edge: tint("panel-edge"),
  ink: tint("ink"),
  inkSoft: tint("ink-soft"),
  inkFaint: tint("ink-faint"),
  gold: tint("gold"),
  goldSoft: tint("gold-soft"),
  rule: tint("rule"),
  tileFill: tint("tile-fill"),
  tileEdge: tint("tile-edge"),
  chipFill: tint("chip-fill"),
  portraitFill: tint("portrait-fill"),
  coin: tint("coin"),
  coinEdge: tint("coin-edge"),
};

const NIGHT_PANEL = tint("card-night-base");
const SUNSET_PANEL = tint("card-sunset-low");
const STARSEA_PANEL = tint("card-starsea-mid");

export const CARD_THEME_DEFS: Record<CardThemeId, CardTheme> = {
  classic: { id: "classic", colors: CLASSIC, stops: [CLASSIC.panel], scrim: null, tones: [] },
  sunset: {
    id: "sunset",
    colors: {
      ...CLASSIC,
      panel: SUNSET_PANEL,
      ink: tint("ink"),
      inkSoft: tint("card-sunset-ink-soft"),
      inkFaint: tint("card-sunset-ink-faint"),
      gold: tint("card-sunset-gold"),
      goldSoft: tint("card-sunset-gold-soft"),
      portraitFill: tint("card-sunset-scrim"),
    },
    stops: [tint("card-sunset-top"), tint("card-sunset-mid"), tint("card-sunset-low"), tint("card-sunset-base")],
    scrim: tint("card-sunset-scrim"),
    tones: [{ color: tint("card-sunset-cloud"), alpha: 0.3 }],
  },
  night: {
    id: "night",
    colors: {
      ...CLASSIC,
      panel: NIGHT_PANEL,
      inkSoft: tint("card-night-ink-soft"),
      inkFaint: tint("card-night-ink-faint"),
      gold: tint("card-night-gold"),
      goldSoft: tint("card-night-gold-soft"),
      portraitFill: tint("card-night-scrim"),
    },
    stops: [tint("card-night-top"), tint("card-night-base")],
    scrim: tint("card-night-scrim"),
    tones: [
      { color: tint("card-night-moon"), alpha: 0.5 },
      { color: tint("card-night-moon"), alpha: 0.2 },
    ],
  },
  starsea: {
    id: "starsea",
    colors: {
      ...CLASSIC,
      panel: STARSEA_PANEL,
      inkSoft: tint("card-starsea-ink-soft"),
      inkFaint: tint("card-starsea-ink-faint"),
      gold: tint("card-starsea-gold"),
      goldSoft: tint("card-starsea-gold-soft"),
      portraitFill: tint("card-starsea-scrim"),
    },
    stops: [tint("card-starsea-top"), tint("card-starsea-mid"), tint("card-starsea-base")],
    scrim: tint("card-starsea-scrim"),
    tones: [{ color: tint("card-starsea-planet"), alpha: 1, aboveScrim: true }],
  },
  paper: {
    id: "paper",
    colors: {
      panel: tint("card-paper-base"),
      edge: tint("card-paper-edge"),
      ink: tint("card-paper-ink"),
      inkSoft: tint("card-paper-ink-soft"),
      inkFaint: tint("card-paper-ink-faint"),
      gold: tint("card-paper-gold"),
      goldSoft: tint("card-paper-gold-soft"),
      rule: tint("card-paper-rule"),
      tileFill: tint("card-paper-tile-fill"),
      tileEdge: tint("card-paper-tile-edge"),
      chipFill: tint("card-paper-chip-fill"),
      portraitFill: tint("card-paper-portrait-fill"),
      coin: tint("coin"),
      coinEdge: tint("card-paper-coin-edge"),
    },
    stops: [tint("card-paper-top"), tint("card-paper-base")],
    scrim: null,
    tones: [{ color: tint("card-paper-line"), alpha: 0.3 }],
  },
};

export function cardTheme(id: CardThemeId): CardTheme {
  return CARD_THEME_DEFS[id];
}

export function cardThemeFill(id: CardThemeId): string | null {
  const { stops } = CARD_THEME_DEFS[id];
  if (id === "classic") return null;
  return `linear-gradient(180deg, ${stops.map((stop, at) => `${stop} ${Math.round((at / (stops.length - 1)) * 100)}%`).join(", ")})`;
}

export function cardThemeSwatch(id: CardThemeId): string {
  return cardThemeFill(id) ?? CARD_THEME_DEFS.classic.colors.panel;
}
