"use client";

import { Suspense } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { UNCOLLECTED_SEGMENTS } from "@/lib/entity-links";
import { isActive, NAV_ITEMS } from "./nav";
import { useShellStrings } from "./strings";

const UNCOLLECTED: readonly string[] = UNCOLLECTED_SEGMENTS;
const BAR_ITEMS = NAV_ITEMS.filter(
  (item) =>
    item.key !== "home" && item.key !== "clothing" && !UNCOLLECTED.includes(item.key) && item.key !== "systems" && item.key !== "guides" && item.key !== "tools" && item.key !== "changelog",
);

function Links({ pathname }: { pathname: string | null }) {
  const t = useTranslations("nav");
  const s = useShellStrings();
  return (
    <nav aria-label={s.mainNav} className="hidden min-w-0 xl:block">
      <ul className="flex items-center gap-0.5">
        {BAR_ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-[2.375rem] items-center rounded-full px-[0.6875rem] font-display text-base leading-none font-extrabold whitespace-nowrap transition-colors duration-150",
                  active ? "bg-action text-action-ink" : "text-ink hover:bg-raise",
                )}
              >
                {t(item.key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function ActiveLinks() {
  return <Links pathname={usePathname()} />;
}

export default function HeaderNav() {
  return (
    <Suspense fallback={<Links pathname={null} />}>
      <ActiveLinks />
    </Suspense>
  );
}
