"use client";

import { useEffect } from "react";
import { useLocale } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import { countView } from "@/lib/pulse";

export default function PageCounter() {
  const pathname = usePathname();
  const locale = useLocale();
  useEffect(() => {
    countView(pathname, locale);
  }, [pathname, locale]);
  return null;
}
