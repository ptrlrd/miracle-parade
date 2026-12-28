import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import type { Voice } from "@/i18n/voices";
import type { FoundIslet, FoundZone } from "@/lib/islet-places";
import { localize } from "@/lib/localize";
import type { Entity } from "@/types/game-data";
import { EntityLink, joinList, RelRow } from "./sections";
import { ShowOnMap } from "./WhereItGrows";

const NAMED_PLACES = 3;
const NAMED_WHEN_MORE = 2;
const STARSEA_ISLETS = "/starsea#islets";

function IsletName({ islet, locale }: { islet: FoundIslet; locale: Locale }) {
  return islet.page ? <EntityLink entity={islet.page} spoken={locale} /> : <>{localize(islet.name, locale)}</>;
}

export function PlacesFact({
  planets,
  zones,
  mapHref,
  voice,
}: {
  planets: readonly Entity[];
  zones: readonly FoundZone[];
  mapHref: string | null;
  voice: Voice;
}) {
  const own = useLocale() as Locale;
  const { t } = voice;
  const islets = zones.flatMap((zone) => zone.islets);
  const named = planets.length === 0 && islets.length <= NAMED_PLACES;
  const locale = named ? own : voice.locale;
  const rest = (text: string) => (
    <a key="rest" href="#where" className="link tap">
      {text}
    </a>
  );
  const names = (list: readonly FoundIslet[]) => list.map((islet) => <IsletName key={islet.name.eng} islet={islet} locale={locale} />);
  const parts: ReactNode[] =
    planets.length > 0
      ? [
          ...planets.map((planet) => <EntityLink key={planet.id} entity={planet} spoken={locale} />),
          rest(t("where.isletCount", { count: islets.length })),
        ]
      : named
        ? names(islets)
        : [
            ...names(islets.slice(0, NAMED_WHEN_MORE)),
            rest(t("where.moreIslets", { count: islets.length - NAMED_WHEN_MORE })),
          ];
  return (
    <>
      <span className="block text-lead leading-snug">{joinList(locale, parts)}</span>
      {mapHref && <ShowOnMap href={mapHref} />}
    </>
  );
}

export function UnnamedIslets() {
  const t = useTranslations("where");
  return (
    <>
      {t.rich("unnamedIslets", {
        link: (chunks) => (
          <Link href={STARSEA_ISLETS} className="link tap">
            {chunks}
          </Link>
        ),
      })}
    </>
  );
}

export function FoundInZones({ zones }: { zones: readonly FoundZone[] }) {
  const locale = useLocale() as Locale;
  return (
    <div id="rel-onIslets" className="scroll-mt-[calc(var(--jump-height,3rem)+3rem)]">
      {zones.map((zone) => {
        const pages = zone.islets.flatMap((islet) => (islet.page ? [islet.page] : []));
        const unlinked = zone.islets.filter((islet) => !islet.page);
        const rules = Object.fromEntries(
          zone.islets.flatMap((islet) =>
            islet.page && islet.unlock ? [[islet.page.id, localize(islet.unlock, locale)]] : [],
          ),
        );
        return (
          <div key={zone.id} className="mt-4 first:mt-0">
            <h3 className="mb-2">
              <Link href={`/starsea#${zone.id}`} className="link tap">
                {localize(zone.title, locale)}
              </Link>{" "}
              <span className="font-sans text-fine font-bold text-muted tabular-nums">{zone.islets.length}</span>
            </h3>
            {pages.length > 0 && <RelRow entities={pages} notes={rules} />}
            {unlinked.length > 0 && (
              <p className="mt-2">
                {joinList(locale, unlinked.map((islet) => localize(islet.name, locale)))}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
