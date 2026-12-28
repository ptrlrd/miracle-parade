"use client";

import type { ReactNode } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, chipClasses, iconButtonClasses, inputClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { needsHelp, type Share } from "@/lib/islet-map";
import { PACIFIC_ZONE } from "@/lib/pacific";
import { SPOT_NOTE_MAX, type IsletMapUp, type IsletMarker } from "@/types/game-data";
import { ZoomBox } from "./ZoomBox";

const NOTE_LANGUAGE = "eng";
const COUNT_FROM = 180;
const TIERS = [1, 2, 3] as const;
const TURNS = [
  ["turnLeft", -15],
  ["turnRight", 15],
  ["turnQuarter", 90],
] as const;
const ARROWS: [("up" | "left" | "down" | "right"), LucideIcon, number, number, string][] = [
  ["up", ArrowUp, 0, -1, "col-start-2"],
  ["left", ArrowLeft, -1, 0, "col-start-1 row-start-2"],
  ["down", ArrowDown, 0, 1, "col-start-2 row-start-2"],
  ["right", ArrowRight, 1, 0, "col-start-3 row-start-2"],
];
const CHECK = "size-5 flex-none cursor-pointer accent-pick";

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: PACIFIC_ZONE }).format(new Date());

type Edit = (change: Partial<IsletMarker>) => void;

export function MarkFields({
  marker,
  at,
  drawing,
  picture,
  more,
  onMore,
  onNudge,
  step,
  onEdit,
  onTyping,
  children,
}: {
  marker: IsletMarker | null;
  at: Share | null;
  drawing: { width: number; height: number; unit: number } | null;
  picture: ReactNode;
  more: boolean;
  onMore: (more: boolean) => void;
  onNudge: (right: number, down: number) => void;
  step: number;
  onEdit: Edit;
  onTyping: (typing: boolean) => void;
  children: ReactNode;
}) {
  const t = useTranslations("isletMap.mark");
  const note = marker?.note?.[NOTE_LANGUAGE] ?? "";
  return (
    <div className="h-41 flex-none lg:h-auto">
      <div className={cn("flex h-full flex-col gap-2 lg:h-auto", more && "max-lg:hidden")}>
        <div className="flex h-28 items-center justify-between gap-2">
          <ZoomBox
            at={at}
            width={drawing?.width ?? 0}
            height={drawing?.height ?? 0}
            label={t("zoom")}
            onDrag={(right, down) => {
              if (drawing) onNudge(right / drawing.unit, down / drawing.unit);
            }}
          >
            {picture}
          </ZoomBox>
          <div className="grid grid-cols-3 gap-1">
            {ARROWS.map(([key, Icon, right, down, seat]) => (
              <button
                key={key}
                type="button"
                aria-label={t(key)}
                aria-disabled={!marker}
                onClick={() => onNudge(right * step, down * step)}
                className={cn(iconButtonClasses(), "touch-manipulation aria-disabled:opacity-55", seat)}
              >
                <Icon aria-hidden className="size-5" strokeWidth={2.4} />
              </button>
            ))}
          </div>
          <Button
            variant="secondary"
            size="compact"
            aria-expanded={more}
            onClick={() => onMore(!more)}
            className="min-w-0 px-3"
          >
            {t(more ? "less" : "more")}
          </Button>
        </div>
        <label className="flex items-center gap-2">
          <span className="max-w-[45%] flex-none text-fine leading-tight font-extrabold">
            {t("note")}
            {note.length >= COUNT_FROM && (
              <span className="block font-normal tabular-nums">{t("noteCount", { count: note.length })}</span>
            )}
          </span>
          <input
            type="text"
            maxLength={SPOT_NOTE_MAX}
            disabled={!marker}
            value={note}
            placeholder={t("notePlaceholder")}
            enterKeyHint="done"
            onFocus={() => onTyping(true)}
            onBlur={() => onTyping(false)}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
            onChange={(event) => onEdit({ note: { ...marker?.note, [NOTE_LANGUAGE]: event.target.value } })}
            className={cn(inputClasses(), "h-11 flex-1 px-3 disabled:opacity-55")}
          />
        </label>
      </div>
      {more && (
        <div className="relative h-full lg:mt-4 lg:h-auto">
          <div className="h-full overflow-y-auto overscroll-contain max-lg:pe-20 lg:h-auto">{children}</div>
          <Button
            variant="secondary"
            size="compact"
            onClick={() => onMore(false)}
            className="absolute end-0 top-0 px-3 lg:hidden"
          >
            {t("less")}
          </Button>
        </div>
      )}
    </div>
  );
}

export function MarkDetails({
  marker,
  oneTier,
  up,
  onEdit,
  onTurn,
  onMatches,
  onSaveDirection,
}: {
  marker: IsletMarker | null;
  oneTier: boolean;
  up: IsletMapUp | null;
  onEdit: Edit;
  onTurn: (degrees: number) => void;
  onMatches: (matches: boolean) => void;
  onSaveDirection: () => void;
}) {
  const t = useTranslations("isletMap.mark");
  const chosen = marker?.tiers ?? [];
  return (
    <div className="flex flex-col gap-3 text-small">
      {!oneTier && (
        <fieldset disabled={!marker} className="disabled:opacity-55">
          <legend className="mb-1 font-extrabold">{t("tiers")}</legend>
          <div className="flex flex-wrap gap-1.5">
            {TIERS.map((n) => {
              const on = chosen.includes(n);
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onEdit({ tiers: on ? chosen.filter((each) => each !== n) : [...chosen, n].sort() })}
                  className={chipClasses({ pressed: on, roomy: true })}
                >
                  {t("tier", { n })}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
      <label className="flex min-h-11 items-center gap-2.5">
        <input
          type="checkbox"
          disabled={!marker}
          checked={marker ? !marker.sure : false}
          onChange={(event) => onEdit({ sure: !event.target.checked })}
          className={CHECK}
        />
        {t("unsure")}
      </label>
      <label className="flex min-h-11 items-center gap-2.5">
        <input
          type="checkbox"
          disabled={!marker || marker.type === "puzzle"}
          checked={marker ? needsHelp(marker) : false}
          onChange={(event) => onEdit({ spoiler: event.target.checked })}
          className={CHECK}
        />
        {t("spoiler")}
      </label>
      <label className="flex items-center gap-2.5">
        <span className="flex-none font-extrabold">{t("seenOn")}</span>
        <input
          type="date"
          max={today()}
          disabled={!marker}
          value={marker?.seenOn ?? ""}
          onChange={(event) => onEdit({ seenOn: event.target.value || undefined })}
          className={cn(inputClasses(), "h-11 flex-1 px-3 disabled:opacity-55")}
        />
      </label>
      <fieldset disabled={!up}>
        <legend className="mb-1 font-extrabold">{t("turn")}</legend>
        <div className="flex flex-wrap gap-1.5">
          {TURNS.map(([key, by]) => (
            <button key={key} type="button" onClick={() => onTurn(by)} className={chipClasses({ roomy: true })}>
              {t(key)}
            </button>
          ))}
        </div>
        <label className="mt-1 flex min-h-11 items-center gap-2.5">
          <input
            type="checkbox"
            checked={up?.confirmed ?? false}
            onChange={(event) => onMatches(event.target.checked)}
            className={CHECK}
          />
          {t("matches")}
        </label>
        <Button variant="secondary" size="compact" onClick={onSaveDirection}>
          {t("saveDirection")}
        </Button>
      </fieldset>
    </div>
  );
}
