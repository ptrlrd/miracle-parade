import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { Spoken } from "@/app/components/entity/Spoken";
import { LeafHeading } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { voices } from "@/i18n/voices";

const STEPS = [
  { key: "anchors", href: "/guides/star-anchors" },
  { key: "leave", href: "/neighbors/elsasani" },
  { key: "zone", href: "/starsea" },
  { key: "land", href: "/islets" },
  { key: "bring", href: "/tools/neighbor-planner" },
] as const;

export async function VoyageSteps() {
  const [t, locale] = await Promise.all([getTranslations("systems"), getLocale() as Promise<Locale>]);
  const { say } = await voices(locale);
  return (
    <section aria-labelledby="system-how">
      <LeafHeading id="system-how" title={t("howItWorks")} tone="starsea" variant="article" />
      <ol className="prose-links flex max-w-measure list-decimal flex-col gap-2 pl-6">
        {STEPS.map(({ key, href }) => {
          const voice = say(`systems.voyageSteps.${key}`);
          return (
            <li key={key}>
              <Spoken locale={voice.locale}>
                {voice.t.rich(`systems.voyageSteps.${key}`, {
                  b: (chunks: ReactNode) => <b className="font-extrabold">{chunks}</b>,
                  link: (chunks: ReactNode) => (
                    <Link href={href} className="link tap">
                      {chunks}
                    </Link>
                  ),
                })}
              </Spoken>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
