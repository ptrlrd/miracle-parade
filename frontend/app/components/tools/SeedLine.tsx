import type { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { CHEST_ZONES, isChest, type SeedSource } from "@/lib/seed-source";

type FlowerWords = ReturnType<typeof useTranslations<"flowers">>;

export function SeedLine({ t, name, source }: { t: FlowerWords; name: string; source: SeedSource }) {
  if (source === "shop") return <p>{t("soldAsSeed", { name })}</p>;
  if (!isChest(source)) return <p>{t("seedUnknown", { name })}</p>;
  return (
    <p className="prose-links">
      {t.rich("seedFromChest", {
        name,
        chest: () => (
          <Link href={CHEST_ZONES[source]} className="link tap">
            {t(`chest.${source}`)}
          </Link>
        ),
      })}
    </p>
  );
}
