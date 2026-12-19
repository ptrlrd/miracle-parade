import type { ReactElement } from "react";
import { cardTheme, type CardThemeId } from "./card-themes";
import { tint } from "./passport-palette";

function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function scatter(seed: number, count: number, width: number, height: number, depth = 1) {
  const next = random(seed);
  return Array.from({ length: count }, (_, index) => ({
    key: index,
    x: next() * width,
    y: next() * depth * height,
    size: next(),
    alpha: 0.35 + next() * 0.5,
  }));
}

function fourPointStar(x: number, y: number, r: number): string {
  return `M${x},${y - r}Q${x},${y} ${x + r},${y}Q${x},${y} ${x},${y + r}Q${x},${y} ${x - r},${y}Q${x},${y} ${x},${y - r}Z`;
}

function cloud(x: number, y: number, scale: number, key: string) {
  return (
    <g key={key} fill={tint("card-sunset-cloud")} fillOpacity={0.3}>
      <ellipse cx={x} cy={y} rx={92 * scale} ry={30 * scale} />
      <ellipse cx={x - 58 * scale} cy={y + 10 * scale} rx={54 * scale} ry={24 * scale} />
      <ellipse cx={x + 60 * scale} cy={y + 12 * scale} rx={58 * scale} ry={22 * scale} />
    </g>
  );
}

function rosette(cx: number, cy: number, outer: number, inner: number, depth: number): string {
  const ratio = (outer - inner) / inner;
  const steps = 360;
  const points: string[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const t = (step / steps) * Math.PI * 2;
    const x = cx + (outer - inner) * Math.cos(t) + depth * Math.cos(ratio * t);
    const y = cy + (outer - inner) * Math.sin(t) - depth * Math.sin(ratio * t);
    points.push(`${step === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return `${points.join("")}Z`;
}

function hatch(width: number, height: number, gap: number): string {
  const lines: string[] = [];
  for (let offset = -height; offset < width; offset += gap) {
    lines.push(`M${offset},${height}L${offset + height},0`);
  }
  return lines.join("");
}

function waves(width: number, height: number, rows: number): string {
  const lines: string[] = [];
  for (let row = 0; row < rows; row += 1) {
    const y = height - 22 - row * 26;
    const span = 90 + row * 14;
    let path = `M-20,${y}`;
    for (let x = -20; x < width + span; x += span) {
      path += `Q${x + span / 4},${y - 10} ${x + span / 2},${y}T${x + span},${y}`;
    }
    lines.push(path);
  }
  return lines.join("");
}

function canvas(width: number, height: number, children: ReactElement[]): ReactElement {
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: "absolute", top: 0, left: 0 }}>
      {children}
    </svg>
  );
}

function sunsetArt(width: number, height: number): ReactElement {
  return canvas(width, height, [
    cloud(width * 0.18, height * 0.12, 1.1, "a"),
    cloud(width * 0.86, height * 0.3, 0.8, "b"),
    cloud(width * 0.7, height * 0.84, 1.3, "c"),
  ]);
}

function nightArt(width: number, height: number): ReactElement {
  const stars = scatter(7, 42, width, height).map((star) =>
    star.size > 0.8 ? (
      <path key={star.key} d={fourPointStar(star.x, star.y, 7)} fill={tint("card-night-star")} fillOpacity={star.alpha} />
    ) : (
      <circle key={star.key} cx={star.x} cy={star.y} r={1.4} fill={tint("card-night-star")} fillOpacity={star.alpha} />
    ),
  );
  const moonX = width - 40;
  return canvas(width, height, [
    <circle key="glow-outer" cx={moonX} cy={200} r={130} fill={tint("card-night-moon-glow")} fillOpacity={0.35} />,
    <circle key="glow-inner" cx={moonX} cy={200} r={92} fill={tint("card-night-moon-glow")} fillOpacity={0.6} />,
    <circle key="moon" cx={moonX} cy={200} r={52} fill={tint("card-night-moon")} fillOpacity={0.5} />,
    ...stars,
  ]);
}

function starseaStars(width: number, height: number): ReactElement {
  const stars = scatter(19, 40, width, height, 0.7).map((star) => (
    <circle key={star.key} cx={star.x} cy={star.y} r={star.size > 0.7 ? 1.8 : 1.2} fill={tint("card-starsea-star")} fillOpacity={star.alpha} />
  ));
  return canvas(width, height, [
    ...stars,
    <path key="waves" d={waves(width, height, 3)} fill="none" stroke={tint("card-starsea-wave")} strokeOpacity={0.22} strokeWidth={2} />,
  ]);
}

function starseaPlanet(width: number, height: number): ReactElement {
  const tall = height > width;
  const radius = tall ? 300 : 250;
  const cx = tall ? width * 0.2 : 110;
  const cy = height - (tall ? 150 : 20);
  const ringX = radius * 1.75;
  const ringY = radius * 0.34;
  const tilt = `rotate(-16 ${cx} ${cy})`;
  return canvas(width, height, [
    <defs key="defs">
      <radialGradient id="planet" cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stopColor={tint("card-starsea-planet")} />
        <stop offset="1" stopColor={tint("card-starsea-planet-deep")} />
      </radialGradient>
    </defs>,
    <path
      key="ring-back"
      d={`M${cx - ringX},${cy}A${ringX},${ringY} 0 0 1 ${cx + ringX},${cy}`}
      transform={tilt}
      fill="none"
      stroke={tint("card-starsea-ring")}
      strokeOpacity={0.3}
      strokeWidth={9}
    />,
    <circle key="planet" cx={cx} cy={cy} r={radius} fill="url(#planet)" />,
    <circle key="rim" cx={cx} cy={cy} r={radius - 2} fill="none" stroke={tint("card-starsea-rim")} strokeOpacity={0.5} strokeWidth={4} />,
    <path
      key="ring-front"
      d={`M${cx - ringX},${cy}A${ringX},${ringY} 0 0 0 ${cx + ringX},${cy}`}
      transform={tilt}
      fill="none"
      stroke={tint("card-starsea-ring")}
      strokeOpacity={0.3}
      strokeWidth={9}
    />,
  ]);
}

function paperArt(width: number, height: number): ReactElement {
  const rosettes = [
    { cx: width - 70, cy: 70, scale: 1 },
    { cx: 70, cy: height - 70, scale: 0.85 },
  ];
  return canvas(width, height, [
    <path key="hatch" d={hatch(width, height, 7)} fill="none" stroke={tint("card-paper-line")} strokeOpacity={0.2} strokeWidth={1} />,
    ...rosettes.flatMap(({ cx, cy, scale }, group) =>
      Array.from({ length: 5 }, (_, index) => (
        <path
          key={`${group}-${index}`}
          d={rosette(cx, cy, 120 * scale, 30 * scale, 18 * scale + index * 14)}
          fill="none"
          stroke={tint("card-paper-line")}
          strokeOpacity={0.3}
          strokeWidth={1}
        />
      )),
    ),
  ]);
}

const ART: Record<
  Exclude<CardThemeId, "classic">,
  { under: (width: number, height: number) => ReactElement; over?: (width: number, height: number) => ReactElement }
> = {
  sunset: { under: sunsetArt },
  night: { under: nightArt },
  starsea: { under: starseaStars, over: starseaPlanet },
  paper: { under: paperArt },
};

const INSET = 16;

export function CardThemeArt({
  theme,
  width,
  height,
  radius,
}: {
  theme: CardThemeId;
  width: number;
  height: number;
  radius: number;
}): ReactElement | null {
  if (theme === "classic") return null;
  const { scrim } = cardTheme(theme);
  const art = ART[theme];
  return (
    <>
      <div style={{ position: "absolute", top: 0, left: 0, width, height, display: "flex" }}>{art.under(width, height)}</div>
      {scrim ? (
        <div
          style={{
            position: "absolute",
            top: INSET,
            left: INSET,
            width: width - INSET * 2,
            height: height - INSET * 2,
            borderRadius: radius - INSET,
            backgroundColor: scrim,
            display: "flex",
          }}
        />
      ) : null}
      {art.over ? (
        <div style={{ position: "absolute", top: 0, left: 0, width, height, display: "flex" }}>{art.over(width, height)}</div>
      ) : null}
    </>
  );
}
