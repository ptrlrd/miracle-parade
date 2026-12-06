import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { HourRange, Season, Weather } from "@/types/game-data";

export type MarkGlyphName =
  | Season
  | Weather
  | "day"
  | "night"
  | "clock"
  | "any"
  | "place"
  | "price"
  | "gift"
  | "birthday";

const GLYPHS: Record<MarkGlyphName, ReactNode> = {
  spring: (
    <>
      <path d="M12 21v-9" />
      <path d="M12 13c-.800-4.500-3.800-6.800-8-7 .200 4.500 3.200 7 8 7zM12 11c.800-4 3.500-6 7.500-6.200-.200 4-3 6.200-7.500 6.200z" />
    </>
  ),
  summer: (
    <>
      <circle cx="12" cy="9.500" r="6.500" />
      <path d="M12 16v5M8.500 21h7M12 12.500l2.500-2.500" />
    </>
  ),
  autumn: (
    <>
      <path d="M5 19C5 10.500 10 5 19 5c0 9-5.500 14-14 14z" />
      <path d="M5 19l8.500-8.500M9 15h3.500M11.500 12.500V9.500" />
    </>
  ),
  winter: (
    <>
      <path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9" />
      <path d="M9.800 4.800 12 7l2.200-2.200M9.800 19.200 12 17l2.200 2.200" />
    </>
  ),
  clear: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2.500M12 18.500V21M3 12h2.500M18.500 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M5.600 18.400l1.800-1.800M16.600 7.400l1.800-1.800" />
    </>
  ),
  rain: (
    <>
      <path d="M7 15a4 4 0 0 1 .600-7.900 5.500 5.500 0 0 1 10.600 1.400A3.300 3.300 0 0 1 17.500 15z" />
      <path d="M8.500 18l-1 3M12.500 18l-1 3M16.500 18l-1 3" />
    </>
  ),
  snow: (
    <path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M12 6l-2-2M12 6l2-2M12 18l-2 2M12 18l2 2" />
  ),
  mist: (
    <path d="M4 8c2.700-2 5.300 2 8 0s5.300-2 8 0M4 13c2.700-2 5.300 2 8 0s5.300-2 8 0M4 18c2.700-2 5.300 2 8 0s5.300-2 8 0" />
  ),
  starfall: (
    <>
      <path d="M16 3.500l1.500 3 3.300.500-2.400 2.300.600 3.300-3-1.600-3 1.600.600-3.300-2.400-2.300 3.300-.500z" />
      <path d="M9.500 13.500 4 20M13 16l-3 4.500M7 11.500 4.500 14" />
    </>
  ),
  day: (
    <>
      <path d="M3 18h18M7 18a5 5 0 0 1 10 0" />
      <path d="M12 7v2.500M5 11l1.800 1.800M19 11l-1.800 1.800" />
    </>
  ),
  night: <path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a7 7 0 1 0 10 10z" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.500" />
      <path d="M12 7.500V12l3 2" />
    </>
  ),
  any: (
    <>
      <circle cx="12" cy="12" r="8.500" />
      <path d="M8 12h8" />
    </>
  ),
  place: (
    <>
      <circle cx="12" cy="12" r="5.500" />
      <path d="M7.200 14.800c-2.600 1.600-4.200 3.200-3.700 4 .700 1.100 4.900-.200 9.500-3s7.800-5.700 7.100-6.800c-.400-.800-2.300-.500-4.900.500" />
    </>
  ),
  price: (
    <>
      <circle cx="12" cy="12" r="8.500" />
      <path d="M12 7.500l3.500 4.500-3.500 4.500L8.500 12z" />
    </>
  ),
  gift: (
    <>
      <path d="M4 10h16v10H4zM3 6.500h18V10H3zM12 6.500V20" />
      <path d="M12 6.500C10 3 6.500 3.500 7.500 6.500M12 6.500c2-3.500 5.500-3 4.500 0" />
    </>
  ),
  birthday: (
    <>
      <path d="M4 20v-7h16v7zM4 16.500c2.700 1.500 5.300-1.500 8 0s5.300-1.500 8 0M12 13V9" />
      <path d="M12 9c-1.200-1-1.200-2.500 0-4 1.200 1.500 1.200 3 0 4z" />
    </>
  ),
};

export function MarkGlyph({ name, className }: { name: MarkGlyphName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={cn("size-[1.125rem] shrink-0", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.800"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {GLYPHS[name]}
    </svg>
  );
}

export interface MarkProps {
  glyph: MarkGlyphName;
  label: ReactNode;
  hideLabel?: boolean;
  className?: string;
}

export function Mark({ glyph, label, hideLabel = false, className }: MarkProps) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-ink", className)}>
      <MarkGlyph name={glyph} />
      <span className={hideLabel ? "sr-only" : undefined}>{label}</span>
    </span>
  );
}

type MarkOptions = Pick<MarkProps, "hideLabel" | "className">;

export function SeasonMark({ season, ...rest }: { season: Season } & MarkOptions) {
  const t = useTranslations("season");
  return <Mark glyph={season} label={t(season)} {...rest} />;
}

export function WeatherMark({ weather, ...rest }: { weather: Weather } & MarkOptions) {
  const t = useTranslations("weather");
  return <Mark glyph={weather} label={t(weather)} {...rest} />;
}

const hh = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

export function timeGlyph([start, end]: HourRange): "day" | "night" | "clock" {
  const wraps = start > end;
  if (!wraps && start >= 5 && end <= 19) return "day";
  if ((wraps && start >= 17 && end <= 7) || (!wraps && (end <= 6 || start >= 18))) return "night";
  return "clock";
}

export function TimeMark({ hours, ...rest }: { hours: HourRange } & MarkOptions) {
  return (
    <Mark
      glyph={timeGlyph(hours)}
      label={<span className="tabular-nums">{`${hh(hours[0])}–${hh(hours[1])}`}</span>}
      {...rest}
    />
  );
}

export function AnyMark({ label, ...rest }: { label: ReactNode } & MarkOptions) {
  return <Mark glyph="any" label={label} {...rest} />;
}
