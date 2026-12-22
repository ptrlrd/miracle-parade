import { getLocale, getTranslations } from "next-intl/server";
import { JumpRow } from "@/app/components/ui/JumpRow";
import type { Locale } from "@/i18n/locales";
import { loadTable } from "@/lib/data-blocks";
import { summarizeKinds } from "@/lib/starsea-kinds";
import type { VoyageZone } from "@/app/components/tools/VoyageGuide";

export async function StarseaJump({ zones }: { zones: VoyageZone[] }) {
  const locale = (await getLocale()) as Locale;
  const [t, voyage, islets] = await Promise.all([
    getTranslations("starsea"),
    getTranslations("voyage"),
    loadTable("islets", locale),
  ]);
  const chips = [
    ...(zones.length > 0 ? [{ id: "map", label: voyage("view.map") }] : []),
    { id: "planets", label: t("planetsTitle") },
    ...(zones.length > 0 ? [{ id: "islets", label: t("jumpIslets") }] : []),
    ...(islets?.sections.some((section) => section.id === "encounters") ? [{ id: "encounters", label: t("encountersChip") }] : []),
    ...(summarizeKinds(zones).length > 0 ? [{ id: "rewards", label: t("jumpKinds") }] : []),
  ];
  if (chips.length < 3) return null;
  return <JumpRow label={t("jump")} chips={chips} />;
}
