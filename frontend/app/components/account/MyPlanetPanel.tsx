"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { setFound, useFoundMap } from "@/app/components/found/found-store";
import {
  PLANET_NAME_MAX,
  setMyPlanet,
  setPlanetName,
  useMyPlanet,
  usePlanetName,
} from "@/app/components/planet/my-planet";
import { IconTile, Select, TextInput } from "@/app/components/ui";
import { UidImport } from "@/app/components/ui/UidImport";
import { planetFromPreview } from "@/lib/enka-import";
import { cn } from "@/lib/cn";
import type { ArtSource } from "@/lib/placeholder-art";

export interface PlanetNeighbor {
  id: string;
  name: string;
  art: ArtSource;
}

export interface PlanetChoice {
  id: string;
  name: string;
}

export function MyPlanetPanel({
  neighbors,
  planets,
}: {
  neighbors: PlanetNeighbor[];
  planets: PlanetChoice[];
}) {
  const t = useTranslations("account");
  const uid = useId();
  const name = usePlanetName();
  const galaxy = useMyPlanet();
  const found = useFoundMap();
  const living = neighbors.filter((neighbor) => neighbor.id in found).length;

  return (
    <section aria-labelledby={`${uid}-title`} className="flex w-full flex-col gap-4">
      <div>
        <h2 id={`${uid}-title`}>{t("planetTitle")}</h2>
        <p className="mt-1 text-small text-muted">{t("planetLead")}</p>
      </div>

      <div className="grid max-w-[44rem] gap-3 sm:grid-cols-2">
        <UidImport
          onImport={(preview) => {
            if (!preview.planet) return null;
            setPlanetName(planetFromPreview(preview, name, PLANET_NAME_MAX));
            return { left: 0 };
          }}
        />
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
          <ul className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))]">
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

    </section>
  );
}
