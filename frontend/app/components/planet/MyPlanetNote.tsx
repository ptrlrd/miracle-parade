"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useFoundReady } from "@/app/components/found/found-store";
import { useMyPlanet } from "./my-planet";

export function MyPlanetNote({ planets }: { planets: { id: string; name: string; href: string }[] }) {
  const t = useTranslations("planet");
  const mine = useMyPlanet();
  const active = useSearchParams().getAll("planet");
  const planet = planets.find((p) => p.id === mine);
  const here = usePathname();
  const ready = useFoundReady();
  if (!ready || planets.length === 0) return null;
  if (planet && active.includes(planet.id)) return null;
  return (
    <p className="on-sheet mb-3 rounded-ctl border-l-8 border-action bg-note px-3.5 py-2.5 text-small font-bold text-ink">
      {planet ? (
        <a href={`${here}?planet=${encodeURIComponent(planet.id)}`} className="link">
          {t("showMine", { name: planet.name })}
        </a>
      ) : (
        <>
          {t("pick")}{" "}
          {planets.map((p, i) => (
            <span key={p.id}>
              {i > 0 && " · "}
              <Link href={p.href} className="link">
                {p.name}
              </Link>
            </span>
          ))}
        </>
      )}
    </p>
  );
}
