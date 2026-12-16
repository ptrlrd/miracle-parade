import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { NotFoundView } from "@/app/components/shell/NotFoundView";
import { buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { BLUEPRINTS_PATH } from "@/lib/blueprints";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notFound");
  return { title: t("metaTitle") };
}

export default function BlueprintNotFound() {
  const t = useTranslations("notFound");
  return (
    <NotFoundView
      back={
        <Link href={BLUEPRINTS_PATH} className={buttonClasses()}>
          {t("blueprints")}
        </Link>
      }
    />
  );
}
