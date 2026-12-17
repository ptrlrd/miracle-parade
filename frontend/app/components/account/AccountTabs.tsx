"use client";

import { useCallback, useRef, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useScrollEdges } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { hashOf } from "@/lib/hash";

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
        className="scroll-fade flex min-w-0 gap-1 overflow-x-auto rounded-[1.75rem] border-2 border-line bg-chip p-1 [scrollbar-width:none] max-sm:grid max-sm:auto-cols-[minmax(max-content,1fr)] max-sm:grid-flow-col"
      >
        {tabs.map((tab) => {
          const here = tab.key === current;
          const className = cn(
            "flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-center font-display text-small leading-[1.1] font-extrabold break-keep whitespace-nowrap transition-colors duration-150 sm:px-5",
            here ? "bg-action text-action-ink" : "text-ink hover:bg-panel-edge",
          );
          const content = (
            <>
              {tab.label}
              {tab.badge ? (
                <span
                  className={cn(
                    "rounded-full px-1.5 font-sans text-fine leading-5 font-extrabold tabular-nums",
                    here ? "bg-action-ink text-action" : "bg-action text-action-ink",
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
