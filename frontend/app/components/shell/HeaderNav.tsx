"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { communitySectionHref } from "@/lib/community";
import { DISCORD_URL, KOFI_URL } from "@/lib/site";
import { useCommunitySections } from "./community-sections";
import { DiscordIcon, Icon, KofiIcon } from "./icons";
import { isActive, isNew, NAV_GROUPS, NAV_ITEMS, PASSPORT_ITEM } from "./nav";
import { NewBadge } from "./NewBadge";
import { SectionArt } from "./SectionArt";
import { ArtMark } from "@/app/components/icons/ArtMark";

const ROW =
  "flex items-center gap-2.5 rounded-ctl p-1.5 font-display text-base leading-tight font-extrabold text-ink transition-colors duration-150 hover:bg-raise";
const ROW_ACTIVE = "bg-raise outline-[3px] outline-action-press";
const GLYPH = "flex size-10 shrink-0 items-center justify-center text-muted";
const HEADING = "mb-1.5 px-1.5 text-fine font-extrabold text-muted";

function CommunityGroup({ pathname, onOpen }: { pathname: string | null; onOpen: () => void }) {
  const t = useTranslations("nav");
  const sections = useCommunitySections();
  if (sections.length === 0) return null;
  return (
    <li className="min-w-0">
      <p className={HEADING}>{t("groups.community")}</p>
      <ul className="flex flex-col gap-0.5">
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
                <SectionArt section="community" className="size-10 rounded-[0.75rem]" />
                <span className="min-w-0 break-words">{section.name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </li>
  );
}

function SiteGroup({ pathname, onOpen }: { pathname: string | null; onOpen: () => void }) {
  const site = useTranslations("site");
  const shell = useTranslations("shell");
  const pages = [
    { href: "/about", art: "book", label: shell("menuAbout") },
    { href: "/developers", art: "code", label: shell("menuApi") },
  ] as const;
  return (
    <li className="min-w-0">
      <p className={HEADING}>{site("name")}</p>
      <ul className="flex flex-col gap-0.5">
        {pages.map((page) => {
          const active = isActive(pathname, page.href);
          return (
            <li key={page.href}>
              <Link
                href={page.href}
                onClick={onOpen}
                aria-current={active ? "page" : undefined}
                className={cn(ROW, active && ROW_ACTIVE)}
              >
                <ArtMark name={page.art} className="size-10 rounded-[0.75rem]" />
                <span className="min-w-0">{page.label}</span>
              </Link>
            </li>
          );
        })}
        <li>
          <a href={KOFI_URL} target="_blank" rel="noopener" onClick={onOpen} className={ROW}>
            <span className={GLYPH}>
              <KofiIcon className="size-5" />
            </span>
            <span className="min-w-0">{shell("menuKofi")}</span>
          </a>
        </li>
        <li>
          <a href={DISCORD_URL} target="_blank" rel="noopener" onClick={onOpen} className={ROW}>
            <span className={GLYPH}>
              <DiscordIcon className="size-5" />
            </span>
            <span className="min-w-0">{shell("menuDiscord")}</span>
          </a>
        </li>
      </ul>
    </li>
  );
}

function Browse({ pathname }: { pathname: string | null }) {
  const t = useTranslations("nav");
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);
  const root = useRef<HTMLDivElement>(null);
  const shown = open && openedAt === pathname;
  const close = () => setOpen(false);

  useEffect(() => {
    if (!shown) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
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
        type="button"
        onClick={() => {
          setOpenedAt(pathname);
          setOpen(!shown);
        }}
        aria-expanded={shown}
        aria-controls="browse-menu"
        className={cn(
          "flex min-h-[2.375rem] cursor-pointer items-center gap-1.5 rounded-full px-3.5 font-display text-base leading-none font-extrabold whitespace-nowrap transition-colors duration-150",
          shown ? "bg-action text-action-ink" : "text-ink hover:bg-raise",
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
          className="on-sheet absolute inset-x-0 top-full z-40 mt-2 max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-[1.625rem] border-[5px] border-bar bg-sheet p-5 text-ink shadow-[0_8px_0_var(--edge)]"
        >
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(11.5rem,1fr))] gap-x-4 gap-y-5">
            {NAV_GROUPS.map((group) => (
              <li key={group.key} className="min-w-0">
                <p className={HEADING}>{t(`groups.${group.key}`)}</p>
                <ul className="flex flex-col gap-0.5">
                  {group.items.map((key) => {
                    const item = NAV_ITEMS.find((entry) => entry.key === key)!;
                    const active = isActive(pathname, item.href);
                    return (
                      <li key={key}>
                        <Link
                          href={item.href}
                          onClick={close}
                          aria-current={active ? "page" : undefined}
                          className={cn(ROW, active && ROW_ACTIVE)}
                        >
                          <SectionArt section={key} className="size-10 rounded-[0.75rem]" />
                          <span className="min-w-0">{t(key)}</span>
                          {isNew(key) && <NewBadge label={t("new")} />}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
            <CommunityGroup pathname={pathname} onOpen={close} />
            <SiteGroup pathname={pathname} onOpen={close} />
          </ul>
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
        "hidden min-h-[2.375rem] items-center gap-1.5 rounded-full px-3 font-display text-base leading-none font-extrabold whitespace-nowrap text-ink transition-colors duration-150 hover:bg-raise lg:flex xl:px-3.5",
        active && "bg-raise",
      )}
    >
      {label}
      {isNew(itemKey) && <NewBadge label={t("new")} />}
    </Link>
  );
}

function Links({ pathname }: { pathname: string | null }) {
  const t = useTranslations("nav");
  return (
    <>
      <Browse pathname={pathname} />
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
