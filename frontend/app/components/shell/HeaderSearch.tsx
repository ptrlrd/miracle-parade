"use client";

import { useEffect, useState } from "react";
import SearchTrigger from "@/app/components/search/SearchTrigger";
import { usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

interface HeroWatch {
  path: string;
  shown: boolean;
}

export default function HeaderSearch() {
  const pathname = usePathname();
  const [watch, setWatch] = useState<HeroWatch | null>(null);

  useEffect(() => {
    const hero = document.querySelector("[data-hero-search]");
    if (!hero) return;
    const bar = document.querySelector("header")?.getBoundingClientRect().height ?? 0;
    const observer = new IntersectionObserver(
      ([entry]) => setWatch({ path: pathname, shown: entry?.isIntersecting ?? false }),
      { rootMargin: `-${Math.round(bar)}px 0px 0px 0px` },
    );
    observer.observe(hero);
    return () => observer.disconnect();
  }, [pathname]);

  const home = pathname === "/";
  const watched = watch?.path === pathname;
  const compact = watched ? watch.shown : home;

  return (
    <div
      className={cn(
        "flex min-w-0 flex-1 px-2 max-md:hidden",
        home || watched ? "justify-end" : "justify-center",
      )}
    >
      <SearchTrigger
        variant="bar"
        large
        short={compact}
        className={cn(
          "flex w-full motion-safe:transition-[max-width] motion-safe:duration-300 motion-safe:ease-out",
          compact ? "max-w-[10.5rem]" : "max-w-[34rem]",
        )}
      />
    </div>
  );
}
