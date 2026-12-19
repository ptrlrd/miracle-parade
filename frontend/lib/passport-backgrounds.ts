import { tint, type PassportToken } from "@/lib/share-card/passport-palette";

export type PhotoBackgroundId =
  | "sky"
  | "dawn"
  | "sunset"
  | "night"
  | "starsea"
  | "meadow"
  | "snowfall"
  | "paper";

export type Painter = (context: CanvasRenderingContext2D, width: number, height: number) => void;

export type PhotoBackground = {
  id: PhotoBackgroundId;
  paint: Painter;
};

export const DEFAULT_BACKGROUND: PhotoBackgroundId = "sky";
export const BACKGROUND_STORAGE_KEY = "mp-passport-background";

type Stop = [number, PassportToken];

export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function wash(context: CanvasRenderingContext2D, width: number, height: number, stops: Stop[]): void {
  const gradient = context.createLinearGradient(0, 0, 0, height);
  for (const [at, token] of stops) gradient.addColorStop(at, tint(token));
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
}

function glow(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  inner: PassportToken,
  outer: PassportToken,
  area: [number, number],
): void {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, tint(inner));
  gradient.addColorStop(1, tint(outer));
  context.fillStyle = gradient;
  context.fillRect(0, 0, area[0], area[1]);
}

function disc(context: CanvasRenderingContext2D, x: number, y: number, radius: number, token: PassportToken, alpha = 1): void {
  context.globalAlpha = alpha;
  context.fillStyle = tint(token);
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 1;
}

function floor(context: CanvasRenderingContext2D, width: number, height: number): void {
  context.save();
  context.translate(width * 0.5, height * 0.93);
  context.scale(1, 0.16);
  const gradient = context.createRadialGradient(0, 0, 0, 0, 0, width * 0.42);
  gradient.addColorStop(0, tint("floor-shadow"));
  gradient.addColorStop(1, tint("floor-shadow-clear"));
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(0, 0, width * 0.42, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function awayFromFigure(x: number, y: number): boolean {
  return Math.abs(x - 0.5) < 0.27 && y > 0.06 && y < 0.95;
}

function scatter(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  random: () => number,
  count: number,
  limit: number,
  draw: (x: number, y: number, pick: number) => void,
): void {
  let placed = 0;
  let guard = 0;
  while (placed < count && guard < count * 20) {
    guard += 1;
    const x = random();
    const y = random() * limit;
    const pick = random();
    if (awayFromFigure(x, y)) continue;
    draw(x * width, y * height, pick);
    placed += 1;
  }
}

function stars(context: CanvasRenderingContext2D, width: number, height: number, seed: number, count: number, limit: number): void {
  const random = seeded(seed);
  scatter(context, width, height, random, count, limit, (x, y, pick) => {
    if (pick > 0.82) {
      disc(context, x, y, width * 0.0048, "star", 0.95);
      disc(context, x, y, width * 0.011, "star", 0.14);
    } else {
      disc(context, x, y, width * 0.0024, "star", 0.5 + pick * 0.4);
    }
  });
}

function cloud(context: CanvasRenderingContext2D, x: number, y: number, size: number, token: PassportToken): void {
  context.fillStyle = tint(token);
  context.beginPath();
  context.ellipse(x, y, size * 1.5, size * 0.42, 0, 0, Math.PI * 2);
  context.ellipse(x - size * 0.45, y - size * 0.3, size * 0.62, size * 0.52, 0, 0, Math.PI * 2);
  context.ellipse(x + size * 0.32, y - size * 0.42, size * 0.78, size * 0.66, 0, 0, Math.PI * 2);
  context.fill();
}

function sky(context: CanvasRenderingContext2D, width: number, height: number): void {
  wash(context, width, height, [
    [0, "backdrop-sky"],
    [0.46, "backdrop-mid"],
    [1, "backdrop-ground"],
  ]);
  glow(context, width * 0.5, height * 0.5, height * 0.55, "blob-gold", "blob-gold-clear", [width, height]);
}

function dawn(context: CanvasRenderingContext2D, width: number, height: number): void {
  wash(context, width, height, [
    [0, "dawn-top"],
    [0.55, "dawn-mid"],
    [1, "dawn-low"],
  ]);
  glow(context, width * 0.5, height * 0.84, height * 0.5, "dawn-sun", "dawn-sun-clear", [width, height]);
  floor(context, width, height);
}

function sunset(context: CanvasRenderingContext2D, width: number, height: number): void {
  wash(context, width, height, [
    [0, "sunset-top"],
    [0.52, "sunset-mid"],
    [1, "sunset-low"],
  ]);
  cloud(context, width * 0.11, height * 0.12, width * 0.075, "sunset-cloud");
  cloud(context, width * 0.88, height * 0.22, width * 0.07, "sunset-cloud-deep");
  cloud(context, width * 0.09, height * 0.46, width * 0.065, "sunset-cloud-deep");
  floor(context, width, height);
}

function night(context: CanvasRenderingContext2D, width: number, height: number): void {
  wash(context, width, height, [
    [0, "night-top"],
    [1, "night-low"],
  ]);
  stars(context, width, height, 4207, 70, 0.8);
  const x = width * 0.82;
  const y = height * 0.11;
  glow(context, x, y, width * 0.26, "moon-halo", "moon-halo-clear", [width, height]);
  disc(context, x, y, width * 0.07, "moon");
  disc(context, x - width * 0.02, y - width * 0.012, width * 0.012, "moon-crater");
  disc(context, x + width * 0.018, y + width * 0.02, width * 0.008, "moon-crater");
  floor(context, width, height);
}

function starsea(context: CanvasRenderingContext2D, width: number, height: number): void {
  wash(context, width, height, [
    [0, "starsea-top"],
    [1, "starsea-low"],
  ]);
  stars(context, width, height, 9113, 60, 0.7);
  const x = width * 0.1;
  const y = height * 0.74;
  const radius = width * 0.09;
  context.save();
  context.globalAlpha = 0.6;
  context.translate(x, y);
  context.rotate(-0.38);
  context.lineWidth = radius * 0.22;
  context.strokeStyle = tint("planet-ring");
  context.beginPath();
  context.ellipse(0, 0, radius * 1.9, radius * 0.5, 0, Math.PI, Math.PI * 2);
  context.stroke();
  context.fillStyle = tint("planet");
  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = tint("planet-shade");
  context.beginPath();
  context.arc(radius * 0.25, radius * 0.2, radius, 0, Math.PI * 2);
  context.clip();
  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.fill();
  context.restore();
  context.save();
  context.globalAlpha = 0.6;
  context.translate(x, y);
  context.rotate(-0.38);
  context.lineWidth = radius * 0.22;
  context.strokeStyle = tint("planet-ring");
  context.beginPath();
  context.ellipse(0, 0, radius * 1.9, radius * 0.5, 0, 0, Math.PI);
  context.stroke();
  context.restore();
  floor(context, width, height);
}

function hill(context: CanvasRenderingContext2D, width: number, height: number, base: number, swell: number, token: PassportToken): void {
  context.fillStyle = tint(token);
  context.beginPath();
  context.moveTo(0, height);
  context.lineTo(0, height * base);
  context.bezierCurveTo(width * 0.22, height * (base - swell), width * 0.42, height * (base - swell * 0.9), width * 0.58, height * (base - swell * 0.2));
  context.bezierCurveTo(width * 0.78, height * (base + swell * 0.3), width * 0.9, height * (base - swell * 0.3), width, height * (base - swell * 0.1));
  context.lineTo(width, height);
  context.closePath();
  context.fill();
}

function flower(context: CanvasRenderingContext2D, x: number, y: number, size: number, petal: PassportToken): void {
  for (let step = 0; step < 5; step += 1) {
    const turn = (step / 5) * Math.PI * 2;
    disc(context, x + Math.cos(turn) * size, y + Math.sin(turn) * size, size * 0.62, petal);
  }
  disc(context, x, y, size * 0.55, "flower-heart");
}

function meadow(context: CanvasRenderingContext2D, width: number, height: number): void {
  wash(context, width, height, [
    [0, "meadow-sky"],
    [0.7, "meadow-haze"],
    [1, "meadow-haze"],
  ]);
  hill(context, width, height, 0.8, 0.07, "meadow-far");
  hill(context, width, height, 0.87, 0.05, "meadow-near");
  context.fillStyle = tint("meadow-front");
  context.fillRect(0, height * 0.955, width, height * 0.045);
  floor(context, width, height);
  const petals: PassportToken[] = ["flower-pink", "flower-yellow", "flower-white"];
  const spots: [number, number][] = [
    [0.08, 0.9],
    [0.18, 0.95],
    [0.27, 0.91],
    [0.74, 0.92],
    [0.85, 0.96],
    [0.93, 0.9],
    [0.13, 0.84],
    [0.9, 0.84],
  ];
  spots.forEach(([x, y], index) => flower(context, width * x, height * y, width * 0.015, petals[index % petals.length]));
}

function snowfall(context: CanvasRenderingContext2D, width: number, height: number): void {
  wash(context, width, height, [
    [0, "snow-top"],
    [1, "snow-low"],
  ]);
  const random = seeded(7331);
  const flakes: [number, number, number, number][] = [];
  for (let count = 0; count < 70; count += 1) {
    const x = random();
    const y = random();
    const size = random();
    const alpha = 0.5 + random() * 0.45;
    flakes.push([x, y, size, alpha]);
  }
  for (const [x, y, size, alpha] of flakes) {
    const center = awayFromFigure(x, y);
    const radius = width * (0.005 + size * size * 0.016);
    disc(context, x * width, y * height, radius, "snow-flake", center ? alpha * 0.45 : alpha);
  }
  glow(context, width * 0.5, height * 1.02, width * 0.7, "snow-ground", "snow-ground-clear", [width, height]);
  floor(context, width, height);
}

function paper(context: CanvasRenderingContext2D, width: number, height: number): void {
  wash(context, width, height, [
    [0, "paper"],
    [1, "paper-low"],
  ]);
  const gap = width / 16;
  const radius = Math.max(0.6, width * 0.0032);
  for (let y = gap * 0.5; y < height; y += gap) {
    for (let x = gap * 0.5; x < width; x += gap) disc(context, x, y, radius, "paper-dot");
  }
  floor(context, width, height);
}

function sized(paint: Painter): Painter {
  return (context, width, height) => {
    if (!(width > 0) || !(height > 0)) return;
    paint(context, width, height);
  };
}

export const PHOTO_BACKGROUNDS: readonly PhotoBackground[] = [
  { id: "sky", paint: sized(sky) },
  { id: "dawn", paint: sized(dawn) },
  { id: "sunset", paint: sized(sunset) },
  { id: "night", paint: sized(night) },
  { id: "starsea", paint: sized(starsea) },
  { id: "meadow", paint: sized(meadow) },
  { id: "snowfall", paint: sized(snowfall) },
  { id: "paper", paint: sized(paper) },
];

export function isBackgroundId(value: unknown): value is PhotoBackgroundId {
  return PHOTO_BACKGROUNDS.some((entry) => entry.id === value);
}

export function paintBackground(
  id: PhotoBackgroundId,
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  const entry = PHOTO_BACKGROUNDS.find((candidate) => candidate.id === id) ?? PHOTO_BACKGROUNDS[0];
  context.save();
  entry.paint(context, width, height);
  context.restore();
}

export function readBackground(): PhotoBackgroundId {
  try {
    const stored = window.localStorage.getItem(BACKGROUND_STORAGE_KEY);
    return isBackgroundId(stored) ? stored : DEFAULT_BACKGROUND;
  } catch {
    return DEFAULT_BACKGROUND;
  }
}

export function writeBackground(id: PhotoBackgroundId): void {
  try {
    window.localStorage.setItem(BACKGROUND_STORAGE_KEY, id);
  } catch {
    return;
  }
}
