"use client";

import { useId, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, Plus } from "lucide-react";
import { Badge, Select, chipClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { breedingRoutes, pairResults, type BreedingPair } from "@/lib/flower-breeding";

export interface FlowerView {
  key: string;
  name: string;
  short: string;
  tier: string;
  seed: boolean;
  icon?: string;
  href?: string;
}

export interface FlowerSpeciesView {
  key: string;
  name: string;
  colors: FlowerView[];
  pairs: BreedingPair[];
}

type Mode = "want" | "have";

function Picture({ flower, className }: { flower: FlowerView; className?: string }) {
  if (!flower.icon) {
    return (
      <span
        aria-hidden
        className={cn("flex-none rounded-full border-2 border-dashed border-rule-strong", className)}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={flower.icon}
      alt=""
      loading="lazy"
      decoding="async"
      className={cn("flex-none object-contain", className)}
    />
  );
}

function Flower({ flower }: { flower: FlowerView }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 font-bold">
      <Picture flower={flower} className="size-8" />
      {flower.href ? (
        <Link href={flower.href} className="link min-w-0">
          {flower.name}
        </Link>
      ) : (
        <span className="min-w-0">{flower.name}</span>
      )}
    </span>
  );
}

function Pairing({
  a,
  b,
  result,
  plus,
  gives,
}: {
  a: FlowerView;
  b: FlowerView;
  result: FlowerView;
  plus: string;
  gives: string;
}) {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <Flower flower={a} />
      <Plus className="size-4 flex-none text-muted" strokeWidth={3} aria-hidden />
      <span className="sr-only">{plus}</span>
      <Flower flower={b} />
      <ArrowRight className="size-4 flex-none text-muted" strokeWidth={3} aria-hidden />
      <span className="sr-only">{gives}</span>
      <Flower flower={result} />
    </span>
  );
}

export function FlowerBreeder({ species }: { species: FlowerSpeciesView[] }) {
  const t = useTranslations("flowers");
  const uid = useId();
  const [speciesKey, setSpeciesKey] = useState(species[0]?.key ?? "");
  const [mode, setMode] = useState<Mode>("want");
  const [target, setTarget] = useState("");
  const [parentA, setParentA] = useState("");
  const [parentB, setParentB] = useState("");

  const current = species.find((entry) => entry.key === speciesKey) ?? species[0];
  const byKey = useMemo(
    () => new Map((current?.colors ?? []).map((color) => [color.key, color])),
    [current],
  );
  const wanted = byKey.get(target);
  const routes = useMemo(
    () =>
      current && wanted
        ? breedingRoutes(wanted.key, current.pairs, (key) => byKey.get(key)?.seed ?? false)
        : [],
    [current, wanted, byKey],
  );

  if (!current) return null;

  const flower = (key: string): FlowerView =>
    byKey.get(key) ?? { key, name: key, short: key, tier: "", seed: false };
  const first = byKey.get(parentA);
  const second = byKey.get(parentB);
  const made = first && second ? pairResults(current.pairs, first.key, second.key) : [];

  const chooseSpecies = (key: string) => {
    setSpeciesKey(key);
    setTarget("");
    setParentA("");
    setParentB("");
  };

  return (
    <div className="flex flex-col gap-5">
      <fieldset className="min-w-0">
        <legend className="font-display text-lead font-extrabold">{t("species")}</legend>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {species.map((entry) => (
            <button
              key={entry.key}
              type="button"
              aria-pressed={entry.key === current.key}
              onClick={() => chooseSpecies(entry.key)}
              className={chipClasses({ pressed: entry.key === current.key, roomy: true })}
            >
              {entry.name}
            </button>
          ))}
        </div>
      </fieldset>

      <div role="tablist" aria-label={t("modeLabel")} className="flex flex-wrap gap-1.5">
        {(["want", "have"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            id={`${uid}-tab-${value}`}
            aria-selected={mode === value}
            aria-controls={`${uid}-panel`}
            onClick={() => setMode(value)}
            className={chipClasses({ pressed: mode === value, roomy: true })}
          >
            {t(value === "want" ? "modeWant" : "modeHave")}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={`${uid}-panel`}
        aria-labelledby={`${uid}-tab-${mode}`}
        className="flex flex-col gap-4"
      >
        {current.pairs.length === 0 && (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 text-small font-bold">
            {t("noPairsSpecies", { name: current.name })}
          </p>
        )}

        {mode === "want" ? (
          <>
            <fieldset className="min-w-0">
              <legend className="font-display text-lead font-extrabold">{t("targetLabel")}</legend>
              <ul className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
                {current.colors.map((color) => {
                  const pressed = color.key === target;
                  return (
                    <li key={color.key} className="min-w-0">
                      <button
                        type="button"
                        aria-pressed={pressed}
                        onClick={() => setTarget(pressed ? "" : color.key)}
                        className={cn(
                          "flex h-full w-full cursor-pointer items-center gap-2 rounded-ctl border-2 px-2 py-1.5 text-left transition-colors duration-150",
                          pressed
                            ? "border-action-press bg-action text-action-ink"
                            : "border-line bg-chip text-ink hover:border-line-strong",
                        )}
                      >
                        <Picture flower={color} className="size-9" />
                        <span className="min-w-0">
                          <span className="block text-small leading-tight font-extrabold break-words">
                            {color.short}
                          </span>
                          <span className={cn("block text-micro", !pressed && "text-muted")}>
                            {color.seed ? t("seedTag") : color.tier}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </fieldset>

            <div aria-live="polite" className="flex flex-col gap-3">
              {!wanted ? (
                <p className="text-small text-muted">{t("pickTarget")}</p>
              ) : (
                <>
                  <h3 className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <Flower flower={wanted} />
                    {wanted.tier && <Badge>{wanted.tier}</Badge>}
                    {wanted.seed && <Badge>{t("seedTag")}</Badge>}
                  </h3>
                  {wanted.seed && <p>{t("soldAsSeed", { name: wanted.name })}</p>}
                  {wanted.seed && routes.length > 0 && <p className="text-small">{t("alsoBred")}</p>}
                  {!wanted.seed && routes.length === 0 && (
                    <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">
                      {t("unpublished", { name: wanted.name })}
                    </p>
                  )}
                  {routes.map((route, index) => (
                    <section key={index} className="panel flex flex-col gap-3">
                      {routes.length > 1 && (
                        <h4 className="font-display text-lead font-extrabold">
                          {t("recipe", { number: index + 1, total: routes.length })}
                        </h4>
                      )}
                      <ol className="flex flex-col">
                        {route.steps.map((step, at) => (
                          <li
                            key={step.result}
                            className="flex flex-col gap-1 border-b-2 border-dashed border-line py-2 first:pt-0 last:border-b-0 last:pb-0 sm:flex-row sm:items-center sm:gap-3"
                          >
                            <span className="flex-none text-fine font-extrabold text-muted tabular-nums sm:w-14">
                              {t("step", { number: at + 1 })}
                            </span>
                            <Pairing
                              a={flower(step.a)}
                              b={flower(step.b)}
                              result={flower(step.result)}
                              plus={t("plus")}
                              gives={t("gives")}
                            />
                          </li>
                        ))}
                      </ol>
                      {route.seeds.length > 0 && (
                        <div>
                          <p className="text-fine font-extrabold text-muted">{t("seedsToBuy")}</p>
                          <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1.5">
                            {route.seeds.map((key) => (
                              <li key={key}>
                                <Flower flower={flower(key)} />
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {route.unknown.map((key) => (
                        <p key={key} className="rounded-ctl bg-note px-3 py-2 text-small font-bold">
                          {t("missingParent", { name: flower(key).name })}
                        </p>
                      ))}
                    </section>
                  ))}
                </>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["parentA", parentA, setParentA],
                  ["parentB", parentB, setParentB],
                ] as const
              ).map(([label, value, change]) => (
                <label key={label} className="flex min-w-0 flex-col gap-1 text-small font-bold">
                  {t(label)}
                  <Select value={value} onChange={(event) => change(event.target.value)}>
                    <option value="">{t("pickColor")}</option>
                    {current.colors.map((color) => (
                      <option key={color.key} value={color.key}>
                        {color.name}
                      </option>
                    ))}
                  </Select>
                </label>
              ))}
            </div>
            <div aria-live="polite">
              {!first || !second ? (
                <p className="text-small text-muted">{t("pickTwo")}</p>
              ) : made.length === 0 ? (
                <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("noPairing")}</p>
              ) : (
                <ul className="panel flex flex-col gap-2.5">
                  {made.map((key) => (
                    <li key={key}>
                      <Pairing
                        a={first}
                        b={second}
                        result={flower(key)}
                        plus={t("plus")}
                        gives={t("gives")}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
