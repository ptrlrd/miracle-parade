"use client";

import { Suspense, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { communitySectionHref } from "@/lib/community";
import { DISCORD_URL, KOFI_URL } from "@/lib/site";
import { useCommunitySections } from "./community-sections";
import { DiscordIcon, Icon, KofiIcon } from "./icons";
import { activeEntry, MENU_COLUMNS, type MenuNames } from "./menu-groups";
import { MenuScroller } from "./MenuScroller";
import { isActive, isNew, NAV_ITEMS, PASSPORT_ITEM } from "./nav";
import { NewBadge } from "./NewBadge";
import { useMenuLabels } from "./use-menu-labels";
import { ArtMark } from "@/app/components/icons/ArtMark";

const LINK =
  "flex items-center rounded-ctl text-small leading-tight font-bold text-ink transition-colors duration-150 hover:bg-hover";
const ROW = cn(LINK, "min-h-11 gap-2.5 px-1.5 py-1 low-mouse:min-h-10");
const ROW_ACTIVE = "bg-peach shadow-[inset_3px_0_0_var(--lantern)]";
const ROW_ART = "size-9 low-mouse:size-8";
const ROW_LABEL = "min-w-0 hyphens-auto [overflow-wrap:anywhere]";
const HEADING = "mb-1 px-1.5 text-fine font-bold text-muted";
const SITE_LINK = cn(LINK, "min-h-11 gap-2 px-2.5");

function Group({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="mb-3 min-w-0 break-inside-avoid xl:last:mb-0">
      <p id={id} className={HEADING}>
        {label}
      </p>
      <ul aria-labelledby={id} className="flex flex-col">
        {children}
      </ul>
    </div>
  );
}

function CommunityGroup({ pathname, onOpen }: { pathname: string | null; onOpen: () => void }) {
  const t = useTranslations("nav");
  const sections = useCommunitySections();
  if (sections.length === 0) return null;
  return (
    <Group label={t("groups.community")}>
      {sections.map((section) => {
        const href = communitySectionHref(section.slug);
        const active = isActive(pathname, href);
        return (
          <li key={section.slug}>
            <Link
              href={href}
              onClick={onOpen}
              aria-current={active ? "page" : undefined}
              className={cn(ROW, active && ROW_ACTIVE)}
            >
              <ArtMark name="community" className={ROW_ART} />
              <span className={ROW_LABEL}>{section.name}</span>
            </Link>
          </li>
        );
      })}
    </Group>
  );
}

function SiteLinks({ pathname, onOpen }: { pathname: string | null; onOpen: () => void }) {
  const site = useTranslations("site");
  const shell = useTranslations("shell");
  const id = useId();
  const pages = [
    { href: "/about", art: "book", label: shell("menuAbout") },
    { href: "/developers", art: "code", label: shell("menuApi") },
  ] as const;
  const outside = [
    { href: KOFI_URL, icon: KofiIcon, label: shell("menuKofi") },
    { href: DISCORD_URL, icon: DiscordIcon, label: shell("menuDiscord") },
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-1 border-t border-line px-4 py-1">
      <p id={id} className="mr-2 px-1.5 text-fine font-bold text-muted">
        {site("name")}
      </p>
      <ul aria-labelledby={id} className="flex flex-wrap items-center gap-x-1">
        {pages.map((page) => {
          const active = isActive(pathname, page.href);
          return (
            <li key={page.href}>
              <Link
                href={page.href}
                onClick={onOpen}
                aria-current={active ? "page" : undefined}
                className={cn(SITE_LINK, active && "bg-peach")}
              >
                <ArtMark name={page.art} className="size-7" />
                {page.label}
              </Link>
            </li>
          );
        })}
        {outside.map((link) => (
          <li key={link.href}>
            <a href={link.href} target="_blank" rel="noopener" onClick={onOpen} className={SITE_LINK}>
              <link.icon className="size-5 text-muted" />
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Browse({ pathname, names }: { pathname: string | null; names: MenuNames }) {
  const t = useTranslations("nav");
  const { entryLabel, groupLabel } = useMenuLabels(names);
  const current = activeEntry(pathname);
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);
  const root = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const shown = open && openedAt === pathname;
  const close = () => setOpen(false);

  useEffect(() => {
    if (!shown) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (root.current?.contains(document.activeElement)) opener.current?.focus();
      setOpen(false);
    };
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [shown]);

  return (
    <div ref={root} className="hidden lg:block">
      <button
        ref={opener}
        type="button"
        onClick={() => {
          setOpenedAt(pathname);
          setOpen(!shown);
        }}
        aria-expanded={shown}
        aria-controls="browse-menu"
        className={cn(
          "flex min-h-11 cursor-pointer items-center gap-1.5 px-3 text-small leading-none font-bold whitespace-nowrap transition-colors duration-150",
          shown ? "text-ink shadow-[inset_0_-3px_0_var(--lantern)]" : "text-muted hover:bg-raise hover:text-ink",
        )}
      >
        {t("browse")}
        <Icon
          name="chevron"
          className={cn("size-4 transition-transform duration-150", shown ? "-rotate-90" : "rotate-90")}
        />
      </button>
      {shown && (
        <nav
          id="browse-menu"
          aria-label={t("browse")}
          className="on-sheet absolute inset-x-0 top-full z-drop mt-1 flex max-h-[calc(100dvh-5.25rem)] flex-col overflow-hidden rounded-panel border border-line bg-sheet text-ink shadow-pop"
        >
          <MenuScroller className="px-4 pt-3.5 pb-2">
            <div className="columns-4 gap-x-3 xl:grid xl:grid-cols-6">
              {MENU_COLUMNS.map((column) => (
                <div key={column[0].key} className="min-w-0">
                  {column.map((group) => (
                    <Group key={group.key} label={groupLabel(group)}>
                      {group.entries.map((entry) => (
                        <li key={entry.id}>
                          <Link
                            href={entry.href}
                            onClick={close}
                            aria-current={entry.id === current ? "page" : undefined}
                            className={cn(ROW, entry.id === current && ROW_ACTIVE)}
                          >
                            <ArtMark name={entry.art} className={ROW_ART} />
                            <span className={ROW_LABEL}>{entryLabel(entry)}</span>
                          </Link>
                        </li>
                      ))}
                    </Group>
                  ))}
                  {column[0].key === "plan" && <CommunityGroup pathname={pathname} onOpen={close} />}
                </div>
              ))}
            </div>
          </MenuScroller>
          <SiteLinks pathname={pathname} onOpen={close} />
        </nav>
      )}
    </div>
  );
}

const MARKET = NAV_ITEMS.find((item) => item.key === "market")!;

function HeaderLink({
  pathname,
  href,
  itemKey,
  label,
}: {
  pathname: string | null;
  href: string;
  itemKey: string;
  label: string;
}) {
  const t = useTranslations("nav");
  const active = isActive(pathname, href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "hidden min-h-11 items-center gap-1.5 px-3 text-small leading-none font-bold whitespace-nowrap text-muted no-underline transition-colors duration-150 hover:bg-raise! hover:text-ink lg:flex",
        active && "text-ink shadow-[inset_0_-3px_0_var(--lantern)]",
      )}
    >
      {label}
      {isNew(itemKey) && <NewBadge label={t("new")} />}
    </Link>
  );
}

function Links({ pathname, names }: { pathname: string | null; names: MenuNames }) {
  const t = useTranslations("nav");
  return (
    <>
      <Browse pathname={pathname} names={names} />
      <HeaderLink pathname={pathname} href={MARKET.href} itemKey={MARKET.key} label={t("market")} />
      <HeaderLink
        pathname={pathname}
        href={PASSPORT_ITEM.href}
        itemKey={PASSPORT_ITEM.key}
        label={t("passport")}
      />
    </>
  );
}

function ActiveLinks({ names }: { names: MenuNames }) {
  return <Links pathname={usePathname()} names={names} />;
}

export default function HeaderNav({ names }: { names: MenuNames }) {
  return (
    <Suspense fallback={<Links pathname={null} names={names} />}>
      <ActiveLinks names={names} />
    </Suspense>
  );
}
