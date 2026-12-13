"use client";

import { Suspense, useEffect, useState } from "react";
import SearchTrigger from "@/app/components/search/SearchTrigger";
import { usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

type Hero = "shown" | "gone";

function HeroWatcher({ onChange }: { onChange: (hero: Hero | null) => void }) {
  const pathname = usePathname();
  useEffect(() => {
    const hero = document.querySelector("[data-hero-search]");
    if (!hero) {
      onChange(null);
      return;
    }
    const bar = document.querySelector("header")?.getBoundingClientRect().height ?? 0;
    const observer = new IntersectionObserver(
      ([entry]) => onChange(entry?.isIntersecting ? "shown" : "gone"),
      { rootMargin: `-${Math.round(bar)}px 0px 0px 0px` },
    );
    observer.observe(hero);
    return () => observer.disconnect();
  }, [pathname, onChange]);
  return null;
}

export default function HeaderSearch() {
  const [hero, setHero] = useState<Hero | null | undefined>(undefined);
  const known = hero !== undefined;
  const compact = hero === "shown";

  const width = known
    ? compact
      ? "max-w-[10.5rem]"
      : "max-w-[34rem]"
    : "max-w-[34rem] [body:has([data-hero-search])_&]:max-w-[10.5rem]";
  const shortLabel = known ? (compact ? "" : "hidden") : "hidden [body:has([data-hero-search])_&]:block";
  const longLabel = known ? (compact ? "hidden" : "") : "[body:has([data-hero-search])_&]:hidden";

  return (
    <div
      className={cn(
        "flex min-w-0 flex-1 px-2 max-md:hidden",
        hero === null ? "justify-center" : "justify-center [body:has([data-hero-search])_&]:justify-end",
      )}
    >
      <SearchTrigger
        variant="bar"
        large
        shortClassName={shortLabel || undefined}
        longClassName={longLabel || undefined}
        className={cn(
          "flex w-full motion-safe:transition-[max-width] motion-safe:duration-300 motion-safe:ease-out",
          width,
        )}
      />
      <Suspense fallback={null}>
        <HeroWatcher onChange={setHero} />
      </Suspense>
    </div>
  );
}
