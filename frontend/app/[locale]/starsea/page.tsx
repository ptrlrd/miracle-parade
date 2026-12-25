import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";
import { StarseaEncounters } from "@/app/components/starsea/StarseaEncounters";
import { StarseaHashMoves } from "@/app/components/starsea/StarseaHashMoves";
import { StarseaIslets } from "@/app/components/starsea/StarseaIslets";
import { StarseaJump } from "@/app/components/starsea/StarseaJump";
import { StarseaKinds } from "@/app/components/starsea/StarseaKinds";
import { StarseaPlanets } from "@/app/components/starsea/StarseaPlanets";
import { VoyageGuide } from "@/app/components/tools/VoyageGuide";
import type { Locale } from "@/i18n/locales";
import { pageMetadata } from "@/lib/seo";
import { loadVoyage, loadVoyageItems } from "@/lib/voyage-load";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata("/starsea", { title: t("starsea.pageTitle"), description: t("starsea.lead") });
}

async function StarseaPage() {
  const locale = (await getLocale()) as Locale;
  const [t, voyage, items] = await Promise.all([
    getTranslations(),
    loadVoyage(locale),
    loadVoyageItems(locale),
  ]);
  return (
    <>
      <PageData
        href="/starsea"
        titleKey="starsea.pageTitle"
        descriptionKey="starsea.lead"
        kind="CollectionPage"
      />
      <PageBand
        compact
        inlineActions
        tone="section-starsea"
        title={t("nav.starsea")}
        lead={t("starsea.leadShort")}
        actions={<SharePage title={t("nav.starsea")} />}
      />
      <PageBody tight className="max-sm:pt-0">
        <StarseaHashMoves />
        <StarseaJump zones={voyage.zones} />
        <section id="map" aria-label={t("starsea.mapTitle")} className="scroll-mt-28">
          {voyage.zones.length > 0 ? (
            <VoyageGuide zones={voyage.zones} encounters={[]} items={items} simple />
          ) : (
            <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("voyage.empty")}</p>
          )}
        </section>
        <div className="mt-6 flex flex-col gap-8 sm:mt-8 sm:gap-10">
          <StarseaPlanets />
          <StarseaIslets zones={voyage.zones} />
          <StarseaEncounters />
          <StarseaKinds zones={voyage.zones} />
        </div>
      </PageBody>
    </>
  );
}

export default withMessages(["voyage", "starsea"], StarseaPage);
