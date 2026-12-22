"use client";

import { useTranslations } from "next-intl";
import { buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { signInHref } from "@/lib/editor-api";

export function SignInView({ next }: { next: string }) {
  const t = useTranslations("account");
  const e = useTranslations("editor");
  return (
    <section aria-labelledby="account-what" className="flex max-w-xl flex-col items-start gap-4">
      <p className="text-small">{t("lead")}</p>
      <a rel="nofollow" href={signInHref(next)} className={buttonClasses({ size: "md" })}>
        {e("signIn")}
      </a>
      <div className="flex w-full flex-col gap-2 border-t border-line-strong pt-4">
        <h2 id="account-what" className="text-headline">
          {t("whatTitle")}
        </h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>{t("whatEdit")}</li>
          <li>{t("whatLists")}</li>
        </ul>
      </div>
      <p className="text-small text-muted">
        {t("kept")}{" "}
        <Link href="/privacy" className="link">
          {t("settings.privacyLink")}
        </Link>
      </p>
      <Link href="/" className="link inline-flex min-h-11 items-center font-bold">
        {t("skip")}
      </Link>
    </section>
  );
}
