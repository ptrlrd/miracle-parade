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

  const hidden = "pointer-events-none invisible min-w-0! max-w-0 opacity-0";
  const width = known
    ? compact
      ? hidden
      : "max-w-[34rem]"
    : "max-w-[34rem] [body:has([data-hero-search])_&]:pointer-events-none [body:has([data-hero-search])_&]:invisible [body:has([data-hero-search])_&]:min-w-0 [body:has([data-hero-search])_&]:max-w-0 [body:has([data-hero-search])_&]:opacity-0";

  return (
    <div
      aria-hidden={compact || undefined}
      className={cn(
        "flex min-w-0 flex-1 px-2 max-md:hidden",
        hero === null ? "justify-center" : "justify-center [body:has([data-hero-search])_&]:justify-end",
      )}
    >
      <SearchTrigger
        variant="bar"
        large
        className={cn(
          "flex w-full motion-safe:transition-[max-width,opacity,visibility] motion-safe:duration-300 motion-safe:ease-out",
          width,
        )}
      />
      <Suspense fallback={null}>
        <HeroWatcher onChange={setHero} />
      </Suspense>
    </div>
  );
}
