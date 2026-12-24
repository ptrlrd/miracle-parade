"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { useNeighborManifest } from "@/app/components/character/neighbor-manifest-store";
import type { Wardrobe } from "@/app/components/character/PiecePicker";
import { dressCharacterBySlug, readWho, withWho, type DressPerson } from "@/lib/dress-characters";
import { cn } from "@/lib/cn";
import { RETURN_PARAM, WEAR_EVENT, withReturn } from "@/lib/studio-return";
import type { SetNames } from "@/lib/wardrobe";
import { NeighborStudio } from "./NeighborStudio";
import { PlayerStudio } from "./PlayerStudio";
import { STAGE_HEIGHT, STUDIO_GRID } from "./StudioApp";
import { WhoPicker } from "./WhoPicker";

interface StudioProps {
  wardrobe: Wardrobe;
  sets: SetNames;
  people: readonly DressPerson[];
}

export function Studio(props: StudioProps) {
  return (
    <Suspense fallback={<StudioWaiting missing={false} />}>
      <StudioSource {...props} />
    </Suspense>
  );
}

function StudioSource({ wardrobe, sets, people }: StudioProps) {
  const params = useSearchParams();
  const [arrival] = useState(() => {
    const query = params.toString();
    const search = query ? `?${query}` : "";
    return { search, who: readWho(search) };
  });
  const [slug, setSlug] = useState<string | null>(
    arrival.who.kind === "character" ? arrival.who.character.slug : null,
  );
  const [search, setSearch] = useState(arrival.search);
  const [unknownWho, setUnknownWho] = useState(arrival.who.kind === "unknown");

  const character = dressCharacterBySlug(slug);
  const person = character ? (people.find((entry) => entry.slug === character.slug) ?? { ...character, name: character.slug, icon: null }) : null;
  const player = useCharacterManifest(character === null);
  const neighbor = useNeighborManifest(character);

  const choose = (next: string | null) => {
    if (next === slug) return;
    setSlug(next);
    setSearch("");
    setUnknownWho(false);
    const url = new URL(window.location.href);
    url.search = withReturn(withWho(next, ""), url.searchParams.get(RETURN_PARAM));
    window.history.replaceState(window.history.state, "", url);
    window.dispatchEvent(new Event(WEAR_EVENT));
  };

  let content;
  if (person) {
    content =
      neighbor.status === "ready" ? (
        <NeighborStudio
          key={`${person.slug}-${neighbor.version}`}
          manifest={neighbor.manifest}
          person={person}
          wardrobe={wardrobe}
          sets={sets}
          search={search}
        />
      ) : (
        <StudioWaiting missing={neighbor.status === "missing"} />
      );
  } else {
    content =
      player.status === "ready" ? (
        <PlayerStudio
          key={player.version}
          manifest={player.manifest}
          wardrobe={wardrobe}
          sets={sets}
          search={search}
          unknownWho={unknownWho}
        />
      ) : (
        <StudioWaiting missing={player.status === "missing"} />
      );
  }

  return (
    <div className="flex flex-col gap-3 lg:gap-4">
      <div>
        <WhoPicker person={person} people={people} onChoose={choose} />
      </div>
      {content}
    </div>
  );
}

function StudioWaiting({ missing }: { missing: boolean }) {
  const t = useTranslations();
  return (
    <div className={STUDIO_GRID}>
      <div data-backdrop="glow" className={cn("studio-backdrop grid place-items-center rounded-panel", STAGE_HEIGHT, "lg:h-full")}>
        <p role="status" className="inline-flex min-h-10 items-center gap-2.5 rounded-ctl border border-line-strong bg-chip px-4 font-display text-small font-extrabold text-ink">
          {missing ? t("model.unavailable") : t("studio.loading")}
        </p>
      </div>
      <div aria-hidden className="flex flex-col gap-3">
        <div className="h-12 rounded-ctl bg-panel" />
        <div className="h-11 rounded-ctl bg-panel" />
        <div className="flex gap-2 overflow-hidden md:grid md:grid-cols-4 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, at) => (
            <div key={at} className="aspect-[4/5] w-[calc((100%-1rem)/2.4)] flex-none rounded-tile bg-panel md:w-auto" />
          ))}
        </div>
      </div>
    </div>
  );
}
