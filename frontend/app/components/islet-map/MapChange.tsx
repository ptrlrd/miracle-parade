"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { isSpotType, positionOf } from "@/lib/islet-map";
import { localize } from "@/lib/localize";
import type { IsletMapUp, IsletMarker } from "@/types/game-data";
import type { OwnChanges } from "@/app/components/contribute/shared";
import { loadIslet, type Loaded } from "./load-islet";

const DIRECTION_PATH = "override.mapUp";
const MARKER_PATH = "markers.";

const islets = new Map<string, Promise<Loaded>>();

function isletOnce(id: string): Promise<Loaded> {
  const asked = islets.get(id) ?? loadIslet(id);
  islets.set(id, asked);
  asked.catch(() => islets.delete(id));
  return asked;
}

function MapChangeLabel({ path }: { path: string }) {
  const t = useTranslations("isletMap.change");
  return <>{t(path === DIRECTION_PATH ? "direction" : "spot")}</>;
}

function isMarker(value: unknown): value is IsletMarker {
  const marker = value as Partial<IsletMarker> | null;
  return typeof marker === "object" && marker !== null && isSpotType(String(marker.type));
}

function SpotValue({ islet, marker }: { islet: string; marker: IsletMarker }) {
  const t = useTranslations("isletMap");
  const tm = useTranslations("isletMap.mark");
  const locale = useLocale() as Locale;
  const format = useSiteFormatter();
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    let live = true;
    isletOnce(islet).then(
      (found) => live && setLoaded(found),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [islet]);

  const note = localize(marker.note, locale);
  const type = tm(`type.${marker.type}`);
  const tiers = marker.tiers ?? [];
  const parts = [
    loaded
      ? t("change.at", { spot: type, place: t(`change.place.${positionOf(loaded.map, loaded.up.degrees, marker)}`) })
      : type,
    note && t("change.note", { note }),
    tiers.length > 0 &&
      new Intl.ListFormat(HTML_LANG[locale], { type: "conjunction" }).format(tiers.map((n) => tm("tier", { n }))),
    marker.seenOn &&
      t("seenOn", { date: format.dateTime(new Date(`${marker.seenOn}T00:00:00Z`), { dateStyle: "long", timeZone: "UTC" }) }),
    !marker.sure && t("notConfirmed"),
    marker.spoiler && tm("spoiler"),
  ];
  return <>{parts.filter(Boolean).join(", ")}</>;
}

function MapChangeValue({ path, value, islet }: { path: string; value: unknown; islet: string }) {
  const t = useTranslations();
  const c = useTranslations("isletMap.change");
  if (path === DIRECTION_PATH && value) {
    const { degrees, confirmed } = value as IsletMapUp;
    const direction = c("degrees", { degrees });
    return <>{confirmed ? c("confirmed", { direction }) : direction}</>;
  }
  if (isMarker(value)) return <SpotValue islet={islet} marker={value} />;
  return <>{value ? c("removed") : t("editor.diff.empty")}</>;
}

export const mapChanges: OwnChanges = (path, islet) =>
  path.startsWith(MARKER_PATH) || path === DIRECTION_PATH
    ? {
        label: <MapChangeLabel path={path} />,
        value: (value) => <MapChangeValue path={path} value={value} islet={islet} />,
      }
    : null;
