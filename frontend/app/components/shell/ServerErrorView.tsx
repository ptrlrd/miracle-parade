"use client";

import { useTranslations } from "next-intl";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { Button, buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";

export function ServerErrorView({ retry, reload = false }: { retry?: () => void; reload?: boolean }) {
  const t = useTranslations("serverError");
  const onRetry = retry ?? (reload ? () => window.location.reload() : undefined);
  return (
    <>
      <PageBand title={t("title")} lead={t("body")} />
      <PageBody>
        <div className="flex flex-wrap items-center gap-2.5">
          {onRetry && <Button onClick={onRetry}>{t("retry")}</Button>}
          <Link href="/" className={buttonClasses({ variant: onRetry ? "secondary" : "primary" })}>
            {t("home")}
          </Link>
        </div>
      </PageBody>
    </>
  );
}
