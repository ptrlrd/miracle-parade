"use client";

import { Suspense } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { UNCOLLECTED_SEGMENTS } from "@/lib/entity-links";
import { SectionArt } from "./SectionArt";
import { DATABASE_NAV, isActive } from "./nav";
import { useShellStrings } from "./strings";

const tabKey = (key: string) => `tab.${key}` as "tab.gallery";

function Tabs({ pathname }: { pathname: string | null }) {
  const t = useTranslations("nav");
  const s = useShellStrings();
  return (
    <nav aria-label={s.sections} className="fixed inset-x-0 bottom-0 z-dock max-w-dvw lg:hidden">
      <div className="on-bar border-t border-night-line bg-bar px-1.5 pb-[env(safe-area-inset-bottom)]">
        <ul className="grid grid-cols-5">
          {DATABASE_NAV.filter((item) => item.key !== "clothing" && item.key !== "npcs" && !UNCOLLECTED_SEGMENTS.includes(item.key)).map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.key} className="flex h-tabbar items-center">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-[3.5rem] w-full flex-col items-center justify-center gap-0.5 px-0.5 text-center text-micro leading-[1.05] font-bold -outline-offset-2 transition-colors duration-150",
                    active ? "text-ink after:absolute after:inset-x-3 after:top-0 after:h-[3px] after:bg-lantern" : "text-muted",
                  )}
                >
                  <SectionArt section={item.key} className="size-8 rounded-[0.5625rem]" />
                  <span className="max-w-full truncate">
                    {t.has(tabKey(item.key)) ? t(tabKey(item.key)) : t(item.key)}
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
