import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { NavItemKey } from "./nav";

export type IconName =
  | NavItemKey
  | "search"
  | "more"
  | "menu"
  | "close"
  | "globe"
  | "check"
  | "chevron"
  | "arrow"
  | "history"
  | "edit";

const PATHS: Record<IconName, ReactNode> = {
  home: <path d="M4 11.5 12 4l8 7.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />,
  neighbors: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" />
      <circle cx="17.2" cy="9" r="2.4" />
      <path d="M16.8 14.6c2.5.3 4.2 2 4.2 4.9" />
    </>
  ),
  gallery: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <path d="m17 13 1.1 2.9L21 17l-2.9 1.1L17 21l-1.1-2.9L13 17l2.9-1.1z" />
    </>
  ),
  furniture: (
    <>
      <path d="M6 11V8a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v3" />
      <path d="M4 13a2 2 0 0 1 4 0v2h8v-2a2 2 0 0 1 4 0v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" />
      <path d="M7 18v2M17 18v2" />
    </>
  ),
  recipes: (
    <>
      <path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
  starsea: (
    <>
      <circle cx="12" cy="12" r="5" />
      <path d="M7.6 14.6c-3 1.9-4.8 3.7-4.3 4.6.7 1.2 5.5-.3 10.7-3.3s8.9-6.4 8.2-7.6c-.5-.9-2.9-.4-6 .9" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="2.5" />
      <path d="M4 10h16M8.500 3.500v4M15.500 3.500v4M8 14h2M14 14h2M8 17h2" />
    </>
  ),
  news: (
    <>
      <path d="M5 5h11v14H7a2 2 0 0 1-2-2z" />
      <path d="M16 9h3v8a2 2 0 0 1-2 2M8 9h5M8 12.500h5M8 16h3" />
    </>
  ),
  guides: (
    <>
      <path d="M12 6.5C10.5 5 8 4.5 4 4.5v13c4 0 6.5.5 8 2 1.5-1.5 4-2 8-2v-13c-4 0-6.5.5-8 2z" />
      <path d="M12 6.5v13" />
    </>
  ),
  tools: (
    <>
      <path d="M4 7h9M19 7h1M4 12h2M12 12h8M4 17h9M19 17h1" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="16" cy="17" r="2" />
    </>
  ),
  clothing: (
    <path d="M8.5 4 4 6.5l1.8 4L8 9.6V20h8V9.6l2.2.9 1.8-4L15.5 4a3.5 3.5 0 0 1-7 0z" />
  ),
  data: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <path d="M3.5 10h17M3.5 14.75h17M9.5 10v9.5" />
    </>
  ),
  changelog: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m20 20-4.2-4.2" />
    </>
  ),
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  check: <path d="m5 12.500 4.500 4.500L19 7" />,
  chevron: <path d="m9 6 6 6-6 6" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  history: (
    <>
      <path d="M4 12a8 8 0 1 0 2.600-5.900L4 8.500" />
      <path d="M4 4.500v4h4M12 8v4.500l3 1.500" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  edit: (
    <>
      <path d="M4 20l1-4.500L16.500 4a2 2 0 0 1 3 0l.500.500a2 2 0 0 1 0 3L8.500 19z" />
      <path d="m14.500 6 3.500 3.500" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.5 2.5 3.8 5.3 3.8 8.5s-1.3 6-3.8 8.5c-2.5-2.5-3.8-5.3-3.8-8.5s1.3-6 3.8-8.5z" />
    </>
  ),
};

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={cn("size-5 shrink-0", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name]}
    </svg>
  );
}
