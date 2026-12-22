"use client";

import type { MouseEvent } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAccount } from "@/app/components/account/account-store";
import { CloseIcon } from "@/app/components/browse/icons";
import { chipClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { hidePlanetNote, setMyPlanet, useMyPlanet, usePlanetNoteHidden } from "./my-planet";
import { noteMode, planetSearch, type NotePlanet } from "./planet-note";

export function MyPlanetNote({
  planets,
}: {
  planets: NotePlanet[];
}) {
  const t = useTranslations("planet");
  const mine = useMyPlanet();
  const hidden = usePlanetNoteHidden();
  const params = useSearchParams();
  const mode = noteMode(planets, mine, hidden, params.getAll("planet"));
  const planet = planets.find((p) => p.id === mine);
  const here = usePathname();
  const signedIn = useAccount().status === "signedIn";
  if (mode === "none") return null;
  const filterHref = (slug: string) => `${here}?${planetSearch(params.toString(), slug)}`;
  const choose = (event: MouseEvent<HTMLAnchorElement>, chosen: NotePlanet, remember: boolean) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    if (remember) {
      if (signedIn) setMyPlanet(chosen.id);
      else hidePlanetNote();
    }
    window.history.replaceState(null, "", filterHref(chosen.slug));
    window.dispatchEvent(new PopStateEvent("popstate"));
  };
  return (
    <div className="on-sheet flex h-[52px] items-center gap-2 rounded-ctl bg-note py-1 pr-1 pl-3.5 text-small text-ink">
      <p className="flex min-w-0 flex-1 items-center gap-x-2.5">
        {mode === "mine" && planet ? (
          <a
            href={filterHref(planet.slug)}
            onClick={(event) => choose(event, planet, false)}
            className="link inline-flex min-h-11 items-center text-fine leading-tight font-bold sm:text-small"
          >
            {t("showMine", { name: planet.name })}
          </a>
        ) : (
          <>
            <span className="min-w-0 text-fine leading-tight font-bold sm:text-small">{t("ask")}</span>
            <span className="flex flex-none gap-1.5">
              {planets.map((p) => (
                <a
                  key={p.id}
                  href={filterHref(p.slug)}
                  onClick={(event) => choose(event, p, true)}
                  className={cn(chipClasses({ touch: true }), "min-h-11 bg-paper sm:min-h-11")}
                >
                  {p.name}
                </a>
              ))}
            </span>
          </>
        )}
      </p>
      <button
        type="button"
        onClick={hidePlanetNote}
        aria-label={t("hideNote")}
        title={t("hideNote")}
        className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-ctl text-ink hover:bg-paper"
      >
        <CloseIcon width="14" height="14" />
      </button>
    </div>
  );
}
