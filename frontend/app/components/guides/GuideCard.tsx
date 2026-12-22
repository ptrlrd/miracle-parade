import {
  Armchair,
  BookOpen,
  Coins,
  Compass,
  CalendarDays,
  Sprout,
  Users,
  type LucideIcon,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { EntryCard, EntryPicture } from "@/app/components/ui/EntryCard";
import { guideTone } from "@/app/components/guides/guide-tone";
import { getSiteFormatter } from "@/i18n/server-format";
import type { Locale } from "@/i18n/locales";
import type { Guide, GuideCategory } from "@/lib/api";
import { entityPath } from "@/lib/entity-links";
import { guideCardArt } from "@/lib/guide-card-art";
import { localize } from "@/lib/localize";

const CATEGORY_ICON: Record<GuideCategory | "other", LucideIcon> = {
  basics: Compass,
  collecting: Sprout,
  money: Coins,
  neighbors: Users,
  decorating: Armchair,
  events: CalendarDays,
  other: BookOpen,
};

export async function GuideCard({ guide, locale }: { guide: Guide; locale: Locale }) {
  const [t, format, art] = await Promise.all([
    getTranslations(),
    getSiteFormatter(),
    guideCardArt(guide, locale),
  ]);
  const category = guide.category.value;
  const Fallback = CATEGORY_ICON[category ?? "other"];
  const tone = guideTone(category);
  const hero = art.picture ? (
    <EntryPicture src={art.picture.src} alt="" />
  ) : (
    <span aria-hidden className="entry-card-icons">
      {art.icons.length > 0 ? (
        art.icons.map((icon) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={icon}
            src={icon}
            alt=""
            width={56}
            height={56}
            loading="lazy"
            decoding="async"
            className="entry-card-icon"
          />
        ))
      ) : (
        <Fallback className="entry-card-glyph" strokeWidth={1.75} />
      )}
    </span>
  );
  return (
    <EntryCard
      href={entityPath({ kind: "guide", slug: guide.slug })}
      title={localize(guide.name, locale)}
      description={localize(guide.description, locale)}
      meta={`${t("guides.updated", {
        date: format.dateTime(new Date(guide.updatedAt), {
          dateStyle: "medium",
          timeZone: "America/Los_Angeles",
        }),
      })} · ${t("guides.readMinutes", { minutes: art.minutes })}`}
      hero={hero}
      tone={tone === "action" ? "starsea" : tone}
      phone="row"
    />
  );
}
