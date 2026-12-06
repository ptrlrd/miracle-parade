import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import SearchTrigger from "@/app/components/search/SearchTrigger";
import { buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notFound");
  return { title: t("metaTitle") };
}

export default function NotFound() {
  const t = useTranslations("notFound");
  return (
    <div className="container-page pt-5 sm:pt-8">
      <div className="sheet flex flex-col items-start gap-5 p-5 sm:flex-row sm:items-center sm:gap-9 sm:p-10">
        <div
          aria-hidden
          className="flex size-28 shrink-0 items-center justify-center rounded-[1.75rem] border-4 border-dashed border-rule-strong font-display text-hero leading-none font-extrabold text-muted sm:size-40"
        >
          ?
        </div>
        <div className="flex max-w-[52ch] flex-col items-start gap-3.5">
          <h1>{t("title")}</h1>
          <p className="text-lead">{t("body")}</p>
          <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:items-center">
            <SearchTrigger
              variant="bar"
              className="flex w-full ring-2 ring-line sm:w-72"
            />
            <Link href="/" className={buttonClasses({ variant: "primary" })}>
              {t("home")}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
