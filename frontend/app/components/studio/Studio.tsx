"use client";

import { Suspense, useLayoutEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { DressRosterProvider } from "@/app/components/character/dress-roster-context";
import { reloadManifest, useCharacterManifest } from "@/app/components/character/manifest-store";
import { useStudioPrefs } from "@/app/components/character/studio-prefs-store";
import { reloadNeighborManifest, useNeighborManifest } from "@/app/components/character/neighbor-manifest-store";
import type { Wardrobe } from "@/app/components/character/PiecePicker";
import { readWho, withWho, type DressPerson } from "@/lib/dress-characters";
import type { PieceOffers } from "@/lib/piece-offers";
import { baseOfBackground } from "@/lib/studio-backgrounds";
import { RETURN_PARAM, WEAR_EVENT, withReturn } from "@/lib/studio-return";
import type { SetNames } from "@/lib/wardrobe";
import { NeighborStudio } from "./NeighborStudio";
import { PlayerStudio } from "./PlayerStudio";
import { StageState } from "./StageState";
import { WhoPicker } from "./WhoPicker";

interface StudioProps {
  wardrobe: Wardrobe;
  sets: SetNames;
  offers: PieceOffers;
  people: readonly DressPerson[];
}

export function Studio(props: StudioProps) {
  return (
    <DressRosterProvider characters={props.people}>
      <Suspense fallback={<StudioWaiting missing={false} name={null} />}>
        <StudioSource {...props} />
      </Suspense>
    </DressRosterProvider>
  );
}

function StudioSource({ wardrobe, sets, offers, people }: StudioProps) {
  const params = useSearchParams();
  const [arrival] = useState(() => {
    const query = params.toString();
    const search = query ? `?${query}` : "";
    return { search, who: readWho(search, people) };
  });
  const [slug, setSlug] = useState<string | null>(
    arrival.who.kind === "character" ? arrival.who.character.slug : null,
  );
  const [search, setSearch] = useState(arrival.search);
  const [unknownWho, setUnknownWho] = useState(arrival.who.kind === "unknown");

  const person = people.find((entry) => entry.slug === slug) ?? null;
  const player = useCharacterManifest(person === null);
  const neighbor = useNeighborManifest(person);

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

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.studioBar = "";
    return () => {
      delete root.dataset.studioBar;
    };
  }, []);

  const picker = <WhoPicker person={person} people={people} onChoose={choose} />;
  if (person) {
    if (neighbor.status !== "ready") {
      return (
        <StudioWaiting
          missing={neighbor.status === "missing"}
          name={person.name}
          picker={picker}
          onRetry={() => reloadNeighborManifest(person)}
        />
      );
    }
    return (
      <NeighborStudio
        key={`${person.slug}-${neighbor.version}`}
        manifest={neighbor.manifest}
        person={person}
        wardrobe={wardrobe}
        sets={sets}
        offers={offers}
        picker={picker}
        search={search}
      />
    );
  }
  if (player.status !== "ready") {
    return <StudioWaiting missing={player.status === "missing"} name={null} picker={picker} onRetry={reloadManifest} />;
  }
  return (
    <PlayerStudio
      key={player.version}
      manifest={player.manifest}
      wardrobe={wardrobe}
      sets={sets}
      offers={offers}
      picker={picker}
      search={search}
      unknownWho={unknownWho}
    />
  );
}

function StudioWaiting({
  missing,
  name,
  picker,
  onRetry = () => {},
}: {
  missing: boolean;
  name: string | null;
  picker?: ReactNode;
  onRetry?: () => void;
}) {
  const { background } = useStudioPrefs();
  return (
    <div className="studio-shell">
      <div className="studio-stage">
        <div data-backdrop={baseOfBackground(background)} className="studio-backdrop relative size-full overflow-hidden rounded-panel max-lg:rounded-none">
          <div className="absolute top-1 left-2 z-edge lg:top-3 lg:left-3">{picker}</div>
          <StageState state={missing ? "failed" : "loading"} name={name} onRetry={onRetry} />
        </div>
      </div>
      <div aria-hidden className="studio-tabs">
        <div className="mt-1 h-12 rounded-ctl bg-panel" />
      </div>
      <div aria-hidden className="studio-panel">
        <div className="h-11 flex-none rounded-ctl bg-panel" />
        <div className="studio-scroller">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-4">
            {Array.from({ length: 12 }, (_, at) => (
              <div key={at} className="aspect-[4/5] rounded-tile bg-panel" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
