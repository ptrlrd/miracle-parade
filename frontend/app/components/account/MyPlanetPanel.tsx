"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { setFound, useFoundMap, useFoundTally } from "@/app/components/found/found-store";
import {
  PLANET_NAME_MAX,
  setMyPlanet,
  setPlanetName,
  useMyPlanet,
  usePlanetName,
} from "@/app/components/planet/my-planet";
import { IconTile, Select, TextInput } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import type { ArtSource } from "@/lib/placeholder-art";
import type { EntityKind } from "@/types/game-data";

export interface PlanetNeighbor {
  id: string;
  name: string;
  art: ArtSource;
}

export interface PlanetChoice {
  id: string;
  name: string;
}

const GALLERY_KINDS: EntityKind[] = ["critter", "crop", "forage"];
const FURNITURE_KINDS: EntityKind[] = ["furniture"];
const RECIPE_KINDS: EntityKind[] = ["recipe"];

export function MyPlanetPanel({
  neighbors,
  planets,
  signedIn,
}: {
  neighbors: PlanetNeighbor[];
  planets: PlanetChoice[];
  signedIn: boolean;
}) {
  const t = useTranslations("account");
  const uid = useId();
  const name = usePlanetName();
  const galaxy = useMyPlanet();
  const found = useFoundMap();
  const gallery = useFoundTally(GALLERY_KINDS);
  const furniture = useFoundTally(FURNITURE_KINDS);
  const recipes = useFoundTally(RECIPE_KINDS);
  const living = neighbors.filter((neighbor) => neighbor.id in found).length;

  return (
    <section aria-labelledby={`${uid}-title`} className="mt-6 flex w-full max-w-[68ch] flex-col gap-4">
      <div>
        <h2 id={`${uid}-title`}>{t("planetTitle")}</h2>
        <p className="mt-1 text-small text-muted">{t("planetLead")}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1 text-small font-bold">
          {t("planetName")}
          <TextInput
            value={name}
            maxLength={PLANET_NAME_MAX}
            placeholder={t("planetNamePlaceholder")}
            autoComplete="off"
            onChange={(event) => setPlanetName(event.target.value)}
          />
        </label>
        {planets.length > 0 && (
          <label className="flex min-w-0 flex-col gap-1 text-small font-bold">
            {t("planetGalaxy")}
            <Select value={galaxy} onChange={(event) => setMyPlanet(event.target.value)}>
              <option value="">{t("planetGalaxyNone")}</option>
              {planets.map((planet) => (
                <option key={planet.id} value={planet.id}>
                  {planet.name}
                </option>
              ))}
            </Select>
          </label>
        )}
      </div>

      {neighbors.length > 0 && (
        <div>
          <h3 className="flex flex-wrap items-baseline gap-x-2.5">
            {t("planetNeighbors")}
            <span className="text-fine font-bold text-muted tabular-nums">
              {t("planetNeighborsCount", { count: living, total: neighbors.length })}
            </span>
          </h3>
          <p className="mt-1 text-fine text-muted">{t("planetNeighborsHint")}</p>
          <ul className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-5">
            {neighbors.map((neighbor) => {
              const here = neighbor.id in found;
              return (
                <li key={neighbor.id} className="min-w-0">
                  <button
                    type="button"
                    aria-pressed={here}
                    onClick={() => setFound(neighbor.id, "neighbor", !here)}
                    className={cn(
                      "block w-full cursor-pointer rounded-ctl border-2 p-1.5 text-center text-micro leading-[1.15] font-bold transition-colors duration-150",
                      here
                        ? "border-action-press bg-action text-action-ink"
                        : "border-line bg-chip text-ink hover:border-line-strong",
                    )}
                  >
                    <IconTile entity={neighbor.art} size="fill" className="mb-1" />
                    <span className="line-clamp-2 break-words">{neighbor.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div>
        <h3>{t("planetFound")}</h3>
        <ul className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-small tabular-nums">
          <li>{t("foundGallery", { count: gallery })}</li>
          <li>{t("foundFurniture", { count: furniture })}</li>
          <li>{t("foundRecipes", { count: recipes })}</li>
        </ul>
      </div>

      <p className="rounded-ctl bg-note px-3.5 py-2.5 text-small font-bold">
        {signedIn ? t("savedAccount") : t("savedBrowser")}
      </p>
    </section>
  );
}
