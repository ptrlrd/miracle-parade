import { headers } from "next/headers";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { getNameLookup } from "@/lib/api";
import { SHOWN_SUGGESTIONS, SIMILAR_HEADER, suggestionsAt } from "@/lib/name-lookup";
import type { EntityKind } from "@/types/game-data";

export async function MissedSuggestions() {
  await connection();
  const listed = (await headers()).get(SIMILAR_HEADER);
  if (!listed) return null;
  const addresses = listed
    .split(",")
    .slice(0, SHOWN_SUGGESTIONS)
    .map((address) => {
      const [segment, slug] = address.split("/");
      try {
        return `${segment}/${decodeURIComponent(slug ?? "")}`;
      } catch {
        return "";
      }
    });
  const lookup = await getNameLookup();
  if (!lookup) return null;
  const locale = (await getLocale()) as Locale;
  const found = suggestionsAt(lookup, addresses, locale);
  if (found.length === 0) return null;
  const t = await getTranslations("notFound");
  const kinds = await getTranslations("kinds");
  return (
    <nav aria-label={t("didYouMean")} className="w-full">
      <p className="text-small font-bold text-ink">{t("didYouMean")}</p>
      <ul className="mt-1.5 flex flex-col gap-1.5">
        {found.map((hit) => (
          <li key={`${hit.segment}/${hit.slug}`}>
            <Link
              href={hit.href}
              className="flex min-h-11 items-center justify-between gap-3 rounded-ctl border-2 border-line bg-paper px-3 py-1.5 hover:bg-ground-deep"
            >
              <span className="font-bold text-ink">{hit.name}</span>
              <span className="shrink-0 text-small text-muted">{kinds(hit.kind as EntityKind | "guide")}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
