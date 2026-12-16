"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useAccount } from "@/app/components/account/account-store";
import { CloseIcon } from "@/app/components/browse/icons";
import { chipClasses } from "@/app/components/ui";
import { HTML_LANG } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { hidePlanetNote, setMyPlanet, useMyPlanet, usePlanetNoteHidden } from "./my-planet";

export function MyPlanetNote({
  planets,
}: {
  planets: { id: string; name: string; href: string }[];
}) {
  const t = useTranslations("planet");
  const lang = HTML_LANG[useLocale()];
  const mine = useMyPlanet();
  const hidden = usePlanetNoteHidden();
  const active = useSearchParams().getAll("planet");
  const planet = planets.find((p) => p.id === mine);
  const here = usePathname();
  const signedIn = useAccount().status === "signedIn";
  if (hidden || planets.length === 0) return null;
  if (planet && active.includes(planet.id)) return null;
  const filterHref = (id: string) => `${here}?planet=${encodeURIComponent(id)}`;
  const names = new Intl.ListFormat(lang, { type: "conjunction" }).format(
    planets.map((p) => p.name),
  );
  return (
    <div className="on-sheet mb-3 flex items-center gap-2 rounded-ctl bg-note py-1.5 pr-1.5 pl-3.5 text-small text-ink">
      <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1.5 py-1">
        {planet ? (
          <a href={filterHref(planet.id)} className="link font-bold">
            {t("showMine", { name: planet.name })}
          </a>
        ) : (
          <>
            <span className="font-bold">{t("pick", { planets: names })}</span>
            <span className="flex flex-wrap gap-1.5">
              {planets.map((p) => (
                <a
                  key={p.id}
                  href={filterHref(p.id)}
                  onClick={() => signedIn && setMyPlanet(p.id)}
                  className={cn(chipClasses(), "bg-paper")}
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
        className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center self-start rounded-full text-ink hover:bg-paper"
      >
        <CloseIcon width="14" height="14" />
      </button>
    </div>
  );
}
