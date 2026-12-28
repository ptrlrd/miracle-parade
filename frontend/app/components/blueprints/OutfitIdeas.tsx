import { useLocale, useTranslations } from "next-intl";
import { IconTile, LeafHeading } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import type { OutfitSet } from "@/types/game-data";

export function OutfitIdeas({ sets }: { sets: readonly OutfitSet[] }) {
  const t = useTranslations();
  const locale = useLocale() as Locale;
  if (sets.length === 0) return null;
  return (
    <section aria-labelledby="outfit-ideas">
      <LeafHeading id="outfit-ideas" title={t("outfitPosts.ideas")} variant="article" />
      <p className="mb-3 max-w-measure text-small">{t("outfitPosts.ideasLead")}</p>
      <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {sets.map((set) => (
          <li key={set.id} className="min-w-0 border-b border-line">
            <Link href={entityHref(set)} className="flex min-h-14 items-center gap-3 rounded-ctl py-2 text-ink no-underline hover:bg-ground-deep">
              <IconTile entity={artSource(set)} size="sm" className="size-10" />
              <span className="min-w-0 flex-1">
                <span className="block font-bold leading-snug [overflow-wrap:anywhere]">{localize(set.name, locale)}</span>
                <span className="mt-0.5 block text-micro text-muted">{t("browse.pieceCount", { count: set.pieces.length })}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
