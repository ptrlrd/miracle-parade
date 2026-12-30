"use client";

import { useCallback, useRef, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useScrollEdges } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { hashOf, stepToHash } from "@/lib/hash";

const noHash = () => "";
const liveHash = () => hashOf(window.location.hash);

export function useHash(): string {
  const pathname = usePathname();
  const subscribe = useCallback(
    (notify: () => void) => {
      window.addEventListener("hashchange", notify);
      window.addEventListener("popstate", notify);
      return () => {
        window.removeEventListener("hashchange", notify);
        window.removeEventListener("popstate", notify);
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pathname],
  );
  return useSyncExternalStore(subscribe, liveHash, noHash);
}

export interface AccountTab {
  key: string;
  label: ReactNode;
  badge?: number;
  href?: string;
}

export function AccountTabs({
  label,
  tabs,
  current,
  className,
}: {
  label: string;
  tabs: readonly AccountTab[];
  current: string;
  className?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const edges = useScrollEdges(track);
  return (
    <nav aria-label={label} className={cn("min-w-0", className)}>
      <div
        ref={track}
        {...edges}
        className="scroll-fade flex min-w-0 gap-1 overflow-x-auto rounded-ctl bg-ground-deep p-1 [scrollbar-width:none] max-sm:grid max-sm:auto-cols-[minmax(max-content,1fr)] max-sm:grid-flow-col"
      >
        {tabs.map((tab) => {
          const here = tab.key === current;
          const className = cn(
            "flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[6px] px-3 text-center text-small leading-[1.1] font-bold break-keep whitespace-nowrap transition-colors duration-150 sm:px-5",
            here ? "bg-pick text-pick-ink" : "text-muted hover:bg-peach",
          );
          const content = (
            <>
              {tab.label}
              {tab.badge ? (
                <span
                  className={cn(
                    "rounded-ctl px-1.5 font-sans text-fine leading-5 font-extrabold tabular-nums",
                    here ? "bg-pick-ink text-pick" : "bg-pick text-pick-ink",
                  )}
                >
                  {tab.badge}
                </span>
              ) : null}
            </>
          );
          if (tab.href) {
            return (
              <Link key={tab.key} href={tab.href} className={className}>
                {content}
              </Link>
            );
          }
          return (
            <a
              key={tab.key}
              href={`#${tab.key}`}
              onClick={(event) => stepToHash(event, tab.key, window)}
              aria-current={here ? "page" : undefined}
              className={className}
            >
              {content}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
