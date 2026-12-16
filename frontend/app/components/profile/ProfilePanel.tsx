"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { usePieceIndex } from "@/app/components/blueprints/BlueprintParts";
import { PieceList, TagRow, useDetailNames } from "@/app/components/profile/ProfileParts";
import { Tag } from "@/app/components/ui";
import type { CreatorProfile } from "@/lib/blueprints";

export function hasProfileDetails(profile: CreatorProfile): boolean {
  return Boolean(
    profile.greeting ||
      profile.server ||
      profile.galaxy ||
      profile.planetName ||
      profile.homeLevel ||
      profile.languages.length ||
      profile.lookingFor.length ||
      profile.playTime ||
      profile.adult ||
      profile.neighbors.length ||
      profile.wearing.length,
  );
}

export function ProfilePanel({
  profile,
  scene,
  without = [],
}: {
  profile: CreatorProfile;
  scene?: ReactNode;
  without?: ("greeting" | "place")[];
}) {
  const t = useTranslations("profile");
  const serverName = useTranslations("server.names");
  const galaxyName = useTranslations("galaxy");
  const names = useDetailNames();
  const index = usePieceIndex();
  if (!hasProfileDetails(profile)) return scene ? <>{scene}</> : null;

  const place = without.includes("place") ? [] : [profile.galaxy && galaxyName(profile.galaxy), profile.server && serverName(profile.server)].filter(Boolean);
  const facts: { label: string; value: string }[] = [
    ...(place.length ? [{ label: t("viewPlace"), value: place.join(" · ") }] : []),
    ...(profile.planetName && !without.includes("place") ? [{ label: t("planetName"), value: profile.planetName }] : []),
    ...(profile.homeLevel ? [{ label: t("homeLevel"), value: t("homeLevelOption", { level: profile.homeLevel }) }] : []),
    ...(profile.playTime ? [{ label: t("playTime"), value: names.time(profile.playTime) }] : []),
  ];

  return (
    <div className="flex flex-col gap-3">
      {scene}
      <section aria-labelledby="creator-details" className="panel flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="creator-details" className="text-lead">
            {t("detailsTitle")}
          </h2>
          {profile.adult && <Tag>{t("adultBadge")}</Tag>}
        </div>
        {profile.greeting && !without.includes("greeting") && <p className="max-w-measure text-base font-bold break-words">{profile.greeting}</p>}
        {facts.length > 0 && (
          <dl className="grid gap-x-6 gap-y-1.5 text-small sm:grid-cols-2">
            {facts.map((fact) => (
              <div key={fact.label} className="flex flex-wrap items-baseline gap-x-1.5">
                <dt className="text-muted">{fact.label}</dt>
                <dd className="font-bold break-words">{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {profile.languages.length > 0 && (
          <div className="flex flex-col gap-1">
            <h3 className="text-small font-bold">{t("languages")}</h3>
            <TagRow tags={profile.languages.map(names.language)} />
          </div>
        )}
        {profile.lookingFor.length > 0 && (
          <div className="flex flex-col gap-1">
            <h3 className="text-small font-bold">{t("lookingFor")}</h3>
            <TagRow tags={profile.lookingFor.map(names.looking)} />
          </div>
        )}
        {profile.neighbors.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <h3 className="text-small font-bold">{t("neighbors")}</h3>
            <PieceList refs={profile.neighbors} index={index} linked />
          </div>
        )}
        {profile.wearing.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <h3 className="text-small font-bold">{t("wearing")}</h3>
            <PieceList refs={profile.wearing} index={index} linked />
          </div>
        )}
      </section>
    </div>
  );
}
