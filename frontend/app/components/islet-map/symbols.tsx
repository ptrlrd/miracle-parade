"use client";

import { MessageCircle, Puzzle } from "lucide-react";
import { cn } from "@/lib/cn";
import { LANDMARK_ICONS, SPOT_ICONS } from "@/lib/islet-icons";
import { BADGE_SIZE, NUMBER_AT, type Line } from "@/lib/islet-pins";
import type { LandmarkType, SpotType } from "@/types/game-data";
import { useIcon, type LoadedIcon } from "./use-icon";

const REACH = 22;
const STAR_POINTS = 5;
const STAR_OUTER = 14.5;
const STAR_INNER = 7;
const GLYPH = 15;
const COIN = "M0-16.5A16.5 16.5 0 1 1 0 16.5A16.5 16.5 0 1 1 0-16.5Z";

const STAR = Array.from({ length: STAR_POINTS * 2 }, (_, at) => {
  const reach = at % 2 === 0 ? STAR_OUTER : STAR_INNER;
  const angle = (Math.PI * at) / STAR_POINTS - Math.PI / 2;
  return `${(Math.cos(angle) * reach).toFixed(2)} ${(Math.sin(angle) * reach + 1).toFixed(2)}`;
}).join("L");

const OUTLINE: Record<SpotType, string> = {
  star: `M${STAR}Z`,
  chest: "M-9-11.5H9A4 4 0 0 1 13-7.5V7.5A4 4 0 0 1 9 11.5H-9A4 4 0 0 1-13 7.5V-7.5A4 4 0 0 1-9-11.5Z",
  neighbor: "M0-13A13 13 0 1 1 0 13A13 13 0 1 1 0-13Z",
  puzzle: "M0-14.5 14.5 0 0 14.5-14.5 0Z",
};

function Glyph({ type }: { type: SpotType }) {
  if (type === "star") return null;
  if (type === "chest") {
    return (
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
        <path d="M-13-2.5H13" />
        <rect x="-2.75" y="-5.25" width="5.5" height="6.5" rx="1.5" fill="currentColor" stroke="none" />
      </g>
    );
  }
  const Icon = type === "neighbor" ? MessageCircle : Puzzle;
  const size = type === "neighbor" ? GLYPH : GLYPH - 2;
  return <Icon x={-size / 2} y={-size / 2} width={size} height={size} strokeWidth={2.6} />;
}

function GameIcon({ icon, className }: { icon: LoadedIcon; className: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...icon} alt="" draggable={false} className={cn("rounded-full object-contain select-none [grid-area:1/1]", className)} />
  );
}

export function SpotSymbol({
  type,
  icon = SPOT_ICONS[type],
  sure = true,
  selected = false,
  number = null,
  className,
}: {
  type: SpotType;
  icon?: string;
  sure?: boolean;
  selected?: boolean;
  number?: number | null;
  className?: string;
}) {
  const picture = useIcon(icon);
  const digits = number === null ? "" : String(number);
  const tab = 9 + digits.length * 6;
  const outline = picture ? COIN : OUTLINE[type];
  const layer = {
    viewBox: `${-REACH} ${-REACH} ${REACH * 2} ${REACH * 2}`,
    className: "size-11 overflow-visible [grid-area:1/1]",
  };
  const fill = picture ? "fill-paper" : selected ? "fill-pick" : type === "star" ? "fill-highlight" : "fill-paper";
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-11 flex-none place-items-center",
        selected && !picture ? "text-pick-ink" : "text-ink",
        className,
      )}
    >
      <svg {...layer}>
        {selected && (
          <>
            <circle r="20" fill="none" strokeWidth="6" className="stroke-paper" />
            <circle r="20" fill="none" strokeWidth="3" className="stroke-pick" />
          </>
        )}
        <path d={outline} strokeWidth="5" strokeLinejoin="round" className="fill-paper stroke-paper" />
        <path
          d={outline}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeDasharray={sure ? undefined : "4 3"}
          className={fill}
        />
        {!picture && <Glyph type={type} />}
      </svg>
      {picture && <GameIcon icon={picture} className="size-[30px]" />}
      {digits && (
        <svg {...layer}>
          <g transform={`translate(${NUMBER_AT.x} ${NUMBER_AT.y})`}>
            <rect
              x={-tab / 2}
              y="-7.5"
              width={tab}
              height="15"
              rx="5"
              strokeWidth="1.5"
              className="fill-ink stroke-paper"
            />
            <text textAnchor="middle" y="3.9" className="fill-paper font-sans text-[11px] font-extrabold">
              {digits}
            </text>
          </g>
        </svg>
      )}
    </span>
  );
}

const FOOT = 3;

const path = (lines: readonly Line[]) =>
  lines.map(([from, to]) => `M${from.x.toFixed(1)} ${from.y.toFixed(1)}L${to.x.toFixed(1)} ${to.y.toFixed(1)}`).join("");

export function Stalk({ lines, behind, spot }: { lines: readonly Line[]; behind: boolean; spot: boolean }) {
  return (
    <svg aria-hidden className="absolute size-px overflow-visible text-ink">
      <path d={path(lines)} fill="none" strokeWidth="5" strokeLinecap="round" className="stroke-paper" />
      <circle r={FOOT + 2} className="fill-paper" />
      <path d={path(lines)} fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray={behind ? "4 3" : undefined} />
      <circle
        r={FOOT}
        stroke="currentColor"
        strokeWidth="1.5"
        className={spot ? "fill-highlight" : behind ? "fill-paper" : "fill-ink"}
      />
    </svg>
  );
}

type BadgeType = Exclude<LandmarkType, "crop">;

const BADGE_GLYPH: Record<BadgeType, string> = {
  building: "M-5 0 0-5 5 0M-3.4-1.2V4.4H3.4V-1.2M-1 4.4V1.4H1V4.4",
  stall: "M-5-1-4-4.4H4L5-1ZM-3.8-1V4.4M3.8-1V4.4M-3.8 1.6H3.8",
  waterwheel: "M0-5A5 5 0 1 0 0 5 5 5 0 1 0 0-5M0-5V5M-5 0H5M-3.5-3.5 3.5 3.5M-3.5 3.5 3.5-3.5",
  shells: "M0 4.6-4.6-1Q-3.8-4.8 0-4.8T4.6-1ZM0 4.6V-4.8M0 4.6-2.4-4M0 4.6 2.4-4",
  aquarium: "M-5-3.6H5V4H-5ZM-5-.8Q-2.5-2.6 0-.8T5-.8M-1.6 1.6H1.6",
  "game-piece": "M-3.6 4.6H3.6L1.8 1.2H-1.8ZM0-4.8A2.7 2.7 0 1 0 0 .8 2.7 2.7 0 1 0 0-4.8",
  sentinel: "M0-5 4.2-3.4V.4Q4.2 3.4 0 5-4.2 3.4-4.2.4V-3.4Z",
};

export function LandmarkBadge({ type, className }: { type: BadgeType; className?: string }) {
  const picture = useIcon(LANDMARK_ICONS[type]);
  return (
    <span
      aria-hidden
      style={{ width: BADGE_SIZE, height: BADGE_SIZE }}
      className={cn("grid flex-none place-items-center text-ink", className)}
    >
      <svg viewBox="-9 -9 18 18" className="size-full [grid-area:1/1]">
        <circle r="8.4" stroke="currentColor" strokeWidth="1.2" className="fill-paper" />
        {!picture && (
          <path
            d={BADGE_GLYPH[type]}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}
      </svg>
      {picture && <GameIcon icon={picture} className="size-5/6" />}
    </span>
  );
}
