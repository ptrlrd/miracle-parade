"use client";

import { Suspense } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { UNCOLLECTED_SEGMENTS } from "@/lib/entity-links";
import { SectionArt } from "./SectionArt";
import { DATABASE_NAV, isActive } from "./nav";
import { useShellStrings } from "./strings";

function Tabs({ pathname }: { pathname: string | null }) {
  const t = useTranslations("nav");
  const s = useShellStrings();
  return (
    <nav aria-label={s.sections} className="fixed inset-x-0 bottom-0 z-30 lg:hidden">
      <div className="on-bar mx-auto max-w-2xl rounded-t-[1.375rem] bg-bar px-1.5 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_0_var(--bar-edge)]">
        <ul className="grid grid-cols-5">
          {DATABASE_NAV.filter((item) => item.key !== "clothing" && item.key !== "npcs" && !UNCOLLECTED_SEGMENTS.includes(item.key)).map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.key} className="flex h-tabbar items-center">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-[3.5rem] w-full flex-col items-center justify-center gap-0.5 rounded-ctl px-0.5 text-center font-display text-micro leading-[1.05] font-extrabold -outline-offset-2 transition-colors duration-150",
                    active ? "bg-action text-action-ink" : "text-ink",
                  )}
                >
                  <SectionArt section={item.key} className="size-8 rounded-[0.5625rem]" />
                  <span className="line-clamp-1 max-w-full break-all">
                    {item.key === "gallery" ? t("tab.gallery") : t(item.key)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}

function ActiveTabs() {
  return <Tabs pathname={usePathname()} />;
}

export default function BottomNav() {
  return (
    <Suspense fallback={<Tabs pathname={null} />}>
      <ActiveTabs />
    </Suspense>
  );
}
