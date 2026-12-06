"use client";

import { Suspense } from "react";
import NextLink from "next/link";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { HTML_LANG, LOCALE_NAMES, LOCALES } from "@/i18n/locales";
import { getPathname, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

interface SwitcherProps {
  compact?: boolean;
  className?: string;
}

function LocaleLinks({ pathname, compact, className }: SwitcherProps & { pathname: string }) {
  const locale = useLocale();
  const t = useTranslations("nav");
  return (
    <div
      role="group"
      aria-label={t("language")}
      className={cn("items-center rounded-full bg-raise p-[3px]", className)}
    >
      {LOCALES.map((code) => (
        <NextLink
          key={code}
          href={getPathname({ href: pathname, locale: code })}
          hrefLang={HTML_LANG[code]}
          lang={HTML_LANG[code]}
          prefetch={false}
          aria-current={code === locale ? "true" : undefined}
          aria-label={compact ? LOCALE_NAMES[code] : undefined}
          title={compact ? LOCALE_NAMES[code] : undefined}
          className={cn(
            "inline-flex items-center rounded-full font-extrabold whitespace-nowrap transition-colors duration-150",
            compact ? "min-h-8 px-2.5 text-fine" : "min-h-10 px-3.5 text-small",
            code === locale ? "bg-ink text-surface" : "text-ink hover:underline",
          )}
        >
          {compact ? HTML_LANG[code].toUpperCase() : LOCALE_NAMES[code]}
        </NextLink>
      ))}
    </div>
  );
}

function CurrentPathLinks(props: SwitcherProps) {
  const query = useSearchParams().toString();
  const pathname = usePathname();
  return <LocaleLinks pathname={query ? `${pathname}?${query}` : pathname} {...props} />;
}

export default function LocaleSwitcher({ compact, className = "inline-flex" }: SwitcherProps) {
  return (
    <Suspense fallback={<LocaleLinks pathname="/" compact={compact} className={className} />}>
      <CurrentPathLinks compact={compact} className={className} />
    </Suspense>
  );
}
