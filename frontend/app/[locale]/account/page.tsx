import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AccountPage } from "@/app/components/account/AccountPage";
import type { Locale } from "@/i18n/locales";
import { listEntities, sectionCounts } from "@/lib/api";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: t("title"), robots: { index: false, follow: false } };
}

async function Page() {
  const locale = (await getLocale()) as Locale;
  const [neighbors, planetoids, totals] = await Promise.all([
    listEntities("neighbor"),
    listEntities("planetoid"),
    sectionCounts(),
  ]);
  return (
    <AccountPage
      neighbors={neighbors.map((neighbor) => ({
        id: neighbor.id,
        name: localize(neighbor.name, locale),
        art: artSource(neighbor),
      }))}
      planets={planetoids.map((planet) => ({ id: planet.id, name: localize(planet.name, locale) }))}
      totals={totals}
    />
  );
}

export default withMessages(["biome", "browse", "catchRecords", "daily", "detail", "marketBoard", "passportHobbies", "passportMaker", "passportPrices", "privacy", "profit", "shareCard", "studio", "tradeBoard", "uidImport"], Page);
