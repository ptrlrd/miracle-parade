"use client";

import { useRef, type KeyboardEvent } from "react";
import { Ban, Check } from "lucide-react";
import type { CharacterSkin, LookColor } from "@/lib/character";
import { cn } from "@/lib/cn";
import { useStudio, useStudioNames } from "./studio-context";
import { cardButton } from "./studio-ui";
import { CardGrid, WornMark } from "./PieceCards";

const LABEL_KEY = { skin: "swatch.skin", hair_color: "swatch.hair", eye_color: "swatch.eye" } as const;
const DEFAULT_KEY = { hair_color: "swatch.defaultHair", eye_color: "swatch.defaultEye" } as const;
const GROUP_KEY = { skin: "appearance.skin", hair_color: "appearance.hairColor", eye_color: "appearance.eyeColor" } as const;

function swatchesOf(colorKey: LookColor, manifest: ReturnType<typeof useStudio>["manifest"]): CharacterSkin[] {
  if (colorKey === "skin") return manifest.skins;
  return colorKey === "hair_color" ? manifest.hairColors : manifest.eyeColors;
}

function useColorChoice(colorKey: LookColor) {
  const { manifest, state, send, announce } = useStudio();
  const { t } = useStudioNames();
  const swatches = swatchesOf(colorKey, manifest);
  const fallback =
    colorKey === "skin"
      ? manifest.defaultSkin
      : colorKey === "hair_color"
        ? manifest.defaultHairColor
        : manifest.defaultEyeColor;
  const value = state.look[colorKey];
  const chosen = swatches.some((swatch) => swatch.id === value) ? (value ?? null) : colorKey === "skin" ? fallback : null;
  const label = (index: number) => t(LABEL_KEY[colorKey], { n: index + 1 });
  const pick = (swatch: CharacterSkin | null, name: string) => {
    send({ type: "color", key: colorKey, value: swatch?.id ?? null });
    announce(t("a11y.nowWearing", { name }));
  };
  return { t, swatches, chosen, label, pick };
}

export function SkinCards() {
  const { t, swatches, chosen, label, pick } = useColorChoice("skin");
  return (
    <CardGrid label={t(GROUP_KEY.skin)}>
      {swatches.map((swatch, index) => {
        const active = chosen === swatch.id;
        const name = label(index);
        return (
          <li key={swatch.id} className="relative min-w-0">
            <button
              type="button"
              data-card
              aria-pressed={active}
              aria-label={name}
              onClick={() => pick(swatch, name)}
              className={cardButton(active)}
            >
              {active && <WornMark />}
              <span className="grid aspect-square w-full place-items-center rounded-ctl border border-line bg-tile">
                <span
                  aria-hidden
                  className="block size-3/5 rounded-ctl border border-line"
                  style={{ background: swatch.color }}
                />
              </span>
              <span aria-hidden className="mt-1.5 px-0.5 text-fine font-extrabold tabular-nums">
                {t("swatch.number", { n: index + 1 })}
              </span>
            </button>
          </li>
        );
      })}
    </CardGrid>
  );
}

const CHIP = "relative grid size-11 flex-none cursor-pointer place-items-center rounded-ctl border-[3px] transition-[border-color,transform] duration-150 active:scale-95";

function chip(active: boolean): string {
  return cn(CHIP, active ? "border-pick" : "border-line hover:border-line-strong");
}

function ColorChips({ colorKey }: { colorKey: Exclude<LookColor, "skin"> }) {
  const { t, swatches, chosen, label, pick } = useColorChoice(colorKey);
  const group = useRef<HTMLDivElement>(null);
  const options: (CharacterSkin | null)[] = [null, ...swatches];
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    const at = options.findIndex((option) => (option?.id ?? null) === chosen);
    let next: number;
    if (step) next = (at + step + options.length) % options.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = options.length - 1;
    else return;
    event.preventDefault();
    const target = options[next];
    pick(target, target ? label(next - 1) : t(DEFAULT_KEY[colorKey]));
    group.current?.querySelectorAll<HTMLButtonElement>("[role=radio]")[next]?.focus();
  };
  return (
    <div
      ref={group}
      role="radiogroup"
      aria-label={t(GROUP_KEY[colorKey])}
      onKeyDown={move}
      className="flex gap-2 max-md:-mx-1 max-md:overflow-x-auto max-md:p-1 max-md:[scrollbar-width:none] md:grid md:grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] md:justify-items-center"
    >
      {options.map((swatch, index) => {
        const active = (swatch?.id ?? null) === chosen;
        const name = swatch ? label(index - 1) : t(DEFAULT_KEY[colorKey]);
        return (
          <button
            key={swatch?.id ?? "default"}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={name}
            title={name}
            tabIndex={active ? 0 : -1}
            onClick={() => pick(swatch, name)}
            className={chip(active)}
            style={swatch ? { background: swatch.color } : undefined}
          >
            {swatch ? null : <Ban aria-hidden className="size-1/2 text-muted" strokeWidth={2} />}
            {active && (
              <span
                aria-hidden
                className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-ctl border border-line bg-action text-action-ink"
              >
                <Check className="size-3" strokeWidth={4} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function ColorPanel({ name, targets }: { name: string; targets: readonly Exclude<LookColor, "skin">[] }) {
  const { t } = useStudioNames();
  return (
    <section
      aria-label={t("colorPanel")}
      className="flex min-w-0 flex-col gap-3 md:order-last md:rounded-tile md:border-2 md:border-line md:bg-panel md:p-3 lg:sticky lg:top-0 lg:self-start"
    >
      <h3 className="font-display text-subhead leading-tight break-words max-md:sr-only">{name}</h3>
      {targets.map((target) => (
        <ColorChips key={target} colorKey={target} />
      ))}
    </section>
  );
}
