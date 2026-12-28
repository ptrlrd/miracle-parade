import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { SpecimenArt } from "@/app/components/art/SpecimenArt";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import type { Voices } from "@/i18n/voices";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import type { Entity, Neighbor } from "@/types/game-data";
import { joinList, RelRow, useBirthdayFormat } from "./sections";

const INVITE_BOND_LEVEL = 3;

export function NeighborCard({
  neighbor,
  skills,
  loves,
  say,
}: {
  neighbor: Neighbor;
  skills: readonly string[];
  loves: readonly Entity[];
  say: Voices["say"];
}) {
  const locale = useLocale() as Locale;
  const t = useTranslations("detail");
  const birthday = useBirthdayFormat();
  const name = localize(neighbor.name, locale);
  const href = entityHref(neighbor);
  const invite = say("detail.neighborCard.inviteAt");
  const more = say("detail.neighborCard.everything");
  const facts: { label: string; value: ReactNode }[] = [
    ...(neighbor.birthday.value ? [{ label: t("birthday"), value: birthday(neighbor.birthday.value) }] : []),
    ...(skills.length > 0 ? [{ label: t("neighborCard.goodAt"), value: joinList(locale, [...skills]) }] : []),
  ];
  return (
    <div className="max-w-[44rem] rounded-callout border border-line p-4 sm:p-5">
      <div className="flex items-center gap-4">
        <SpecimenArt source={artSource(neighbor)} label="" className="size-16 flex-none" />
        <h3 className="min-w-0 text-headline [overflow-wrap:anywhere]">
          <Link href={href} className="link inline-flex min-h-11 items-center">
            {name}
          </Link>
        </h3>
      </div>
      {facts.length > 0 && (
        <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-3">
          {facts.map((fact) => (
            <div key={fact.label}>
              <dt className="text-small font-bold text-muted">{fact.label}</dt>
              <dd className="font-extrabold">{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {loves.length > 0 && (
        <div className="mt-4">
          <h4 className="mb-2 text-small font-bold text-muted">{t("loves")}</h4>
          <RelRow entities={loves} />
        </div>
      )}
      <div className="mt-4">
        <h4 className="text-small font-bold text-muted">{t("neighborCard.invite")}</h4>
        <p>
          {invite.t("detail.neighborCard.inviteAt", {
            level: INVITE_BOND_LEVEL,
            name: localize(neighbor.name, invite.locale),
          })}
        </p>
      </div>
      <p className="mt-2">
        <Link href={href} className="link inline-flex min-h-11 items-center font-extrabold">
          {more.t("detail.neighborCard.everything", { name: localize(neighbor.name, more.locale) })}
        </Link>
      </p>
    </div>
  );
}
