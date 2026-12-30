"use client";

import { Suspense, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { UserRound } from "lucide-react";
import { SignInLink } from "@/app/components/account/AccountButton";
import { SignOutButton } from "@/app/components/account/SignOutButton";
import { useAccount } from "@/app/components/account/account-store";
import { iconButtonClasses } from "@/app/components/ui/Button";
import { ScrollFade } from "@/app/components/ui/ScrollFade";
import { InstallLink } from "@/app/components/install/InstallLink";
import { Link, usePathname } from "@/i18n/navigation";
import ThemeToggle from "@/app/components/ThemeToggle";
import { cn } from "@/lib/cn";
import { communitySectionHref } from "@/lib/community";
import { DISCORD_URL, KOFI_URL, SOCIAL_LINKS } from "@/lib/site";
import { useResetHour } from "@/app/components/server/server-store";
import { nextReset } from "@/lib/daily-reset";
import { timeLeft } from "@/lib/market-board";
import { useCommunitySections } from "./community-sections";
import { DiscordIcon, Icon, InstagramIcon, KofiIcon, TikTokIcon, XIcon, YouTubeIcon } from "./icons";
import LocaleSwitcher from "./LocaleSwitcher";
import { activeEntry, PHONE_GROUPS, PHONE_TOP_ENTRY, type MenuNames } from "./menu-groups";
import { MenuScroller } from "./MenuScroller";
import Modal from "./Modal";
import { isActive, isNew, PASSPORT_ITEM } from "./nav";
import { NewBadge } from "./NewBadge";
import { ArtMark, type MarkName } from "@/app/components/icons/ArtMark";
import { useMenuLabels } from "./use-menu-labels";
import { useShellStrings } from "./strings";

const SOCIAL_APPS = {
  X: { icon: XIcon, tile: "bg-social-x text-snow" },
  Instagram: { icon: InstagramIcon, tile: "bg-(image:--social-instagram) text-snow" },
  TikTok: { icon: TikTokIcon, tile: "bg-social-tiktok text-snow" },
  YouTube: { icon: YouTubeIcon, tile: "bg-social-youtube text-snow" },
};
const TILE =
  "flex size-[3.75rem] items-center justify-center rounded-[1.25rem] transition-transform duration-150 group-hover/app:-translate-y-0.5";
const APP_LINK = "group/app flex flex-col items-center gap-1.5 rounded-ctl text-center";
const APP_GRID = "-mx-1.5 grid grid-cols-4 gap-y-3.5 lg:grid-cols-7 lg:gap-y-4 short:grid-cols-7";
const GROUP_HEADING = "mb-2 px-1 text-fine font-bold text-muted outline-none";
const TOP_LINK =
  "flex min-h-14 items-center gap-2.5 rounded-panel border border-line px-2 py-1.5 text-small leading-tight font-bold text-ink transition-colors duration-150 hover:bg-hover";
const APP_LABEL = "w-full text-micro leading-tight font-bold tracking-tight hyphens-auto [overflow-wrap:anywhere]";
const PAGES = [
  { key: "about", href: "/about", art: "book", label: "menuAbout" },
  { key: "api", href: "/developers", art: "code", label: "menuApi" },
] as const;
const DOCK =
  "inline-flex size-11 items-center justify-center rounded-full text-ink transition-colors duration-150 hover:bg-night-3";

function subscribeSecond(onChange: () => void): () => void {
  const timer = window.setInterval(onChange, 1000);
  return () => window.clearInterval(timer);
}

const currentSecond = () => Math.floor(Date.now() / 1000);
const serverNull = () => null;

function ResetClock() {
  const t = useTranslations("shell");
  const second = useSyncExternalStore(subscribeSecond, currentSecond, serverNull);
  const resetHour = useResetHour();
  if (second === null) return <span />;
  const now = second * 1000;
  return <span className="tabular-nums">{t("phoneReset", timeLeft(nextReset(now, resetHour).getTime(), now))}</span>;
}

function App({
  href,
  art,
  label,
  active,
  onOpen,
}: {
  href: string;
  art: MarkName;
  label: string;
  active: boolean;
  onOpen: () => void;
}) {
  return (
    <li className="min-w-0">
      <Link href={href} onClick={onOpen} aria-current={active ? "page" : undefined} className={APP_LINK}>
        <ArtMark
          name={art}
          className={cn(
            "size-[3.75rem] transition-transform duration-150 group-hover/app:-translate-y-0.5",
            active && "outline-[3px] outline-offset-2 outline-focus",
          )}
        />
        <span className={APP_LABEL}>{label}</span>
      </Link>
    </li>
  );
}

function AppGroup({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <section data-menu-group={id} aria-labelledby={`menu-${id}`}>
      <h3 id={`menu-${id}`} tabIndex={-1} className={GROUP_HEADING}>
        {label}
      </h3>
      <ul className={APP_GRID}>{children}</ul>
    </section>
  );
}

function CommunityApps({ pathname, onOpen }: { pathname: string | null; onOpen: () => void }) {
  const t = useTranslations("nav");
  const sections = useCommunitySections();
  if (sections.length === 0) return null;
  return (
    <AppGroup id="community" label={t("groups.community")}>
      {sections.map((section) => {
        const href = communitySectionHref(section.slug);
        return (
          <App
            key={section.slug}
            href={href}
            art="community"
            label={section.name}
            active={isActive(pathname, href)}
            onOpen={onOpen}
          />
        );
      })}
    </AppGroup>
  );
}

function GroupJumps({
  current,
  groups,
  onJump,
}: {
  current: string;
  groups: { key: string; label: string }[];
  onJump: (key: string) => void;
}) {
  const s = useShellStrings();
  const row = useRef<HTMLUListElement>(null);
  useEffect(() => {
    row.current?.querySelector("[aria-current]")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [current]);
  return (
    <nav aria-label={s.sections} className="-mx-2 border-t border-line lg:hidden short:hidden">
      <ScrollFade className="overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <ul ref={row} className="flex w-max flex-nowrap">
          {groups.map((group) => (
            <li key={group.key} className="flex-none">
              <button
                type="button"
                aria-current={group.key === current ? "true" : undefined}
                onClick={() => onJump(group.key)}
                className="jump-link cursor-pointer"
              >
                {group.label}
              </button>
            </li>
          ))}
        </ul>
      </ScrollFade>
    </nav>
  );
}

function OutsideApp({
  href,
  rel = "noopener",
  label,
  tile,
  shade,
  onOpen,
  children,
}: {
  href: string;
  rel?: string;
  label: string;
  tile: string;
  shade: string;
  onOpen: () => void;
  children: ReactNode;
}) {
  return (
    <li className="min-w-0">
      <a href={href} target="_blank" rel={rel} onClick={onOpen} className={APP_LINK}>
        <span className={cn(TILE, shade, tile)}>{children}</span>
        <span className={APP_LABEL}>{label}</span>
      </a>
    </li>
  );
}

function Menu({ pathname, names }: { pathname: string | null; names: MenuNames }) {
  const t = useTranslations("nav");
  const shell = useTranslations("shell");
  const site = useTranslations("site");
  const s = useShellStrings();
  const account = useAccount();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const { entryLabel, groupLabel } = useMenuLabels(names);
  const currentEntry = activeEntry(pathname);
  const list = useRef<HTMLDivElement>(null);
  const picked = useRef<string | null>(null);
  const [group, setGroup] = useState<string>(PHONE_GROUPS[0].key);

  const groupsIn = () => [
    ...(list.current?.querySelectorAll<HTMLElement>("[data-menu-group]") ?? []),
  ];
  const follow = (scroller: HTMLElement) => {
    const atEnd = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 8;
    if (atEnd && picked.current) return setGroup(picked.current);
    const edge = scroller.getBoundingClientRect().top + 16;
    const reached = groupsIn().filter(
      (section) =>
        section.getBoundingClientRect().top <= edge && PHONE_GROUPS.some((entry) => entry.key === section.dataset.menuGroup),
    );
    setGroup(reached.at(-1)?.dataset.menuGroup ?? PHONE_GROUPS[0].key);
  };
  const jump = (key: string) => {
    const target = groupsIn().find((section) => section.dataset.menuGroup === key);
    if (!target) return;
    picked.current = key;
    setGroup(key);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
    target.querySelector<HTMLElement>("h3")?.focus({ preventScroll: true });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={s.menu}
        className={iconButtonClasses()}
      >
        <Icon name="menu" />
      </button>
      {open && (
        <Modal
          onClose={close}
          label={s.menu}
          className="items-end justify-center p-3 sm:items-center lg:items-start lg:justify-end lg:p-0 short:items-center short:p-1.5"
        >
          <div className="on-sheet flex max-h-[92dvh] w-full max-w-[23rem] flex-col rounded-[2.75rem] border-[6px] border-bar bg-sheet ring-1 ring-night-line px-5 pt-5 pb-4 text-ink shadow-pop lg:mt-[calc(var(--spacing-header)+0.75rem)] lg:mr-[calc(max(0px,(100vw-80.5rem)/2)+var(--spacing-gutter))] lg:max-h-[calc(100dvh-var(--spacing-header)-2rem)] lg:max-w-[41rem] lg:rounded-[2.25rem] lg:px-6 lg:pt-6 short:max-h-[calc(100dvh-0.75rem)] short:max-w-[44rem] short:rounded-[1.75rem] short:pt-2 short:pb-2">
            <div className="short:flex short:flex-row-reverse short:items-center short:justify-between short:gap-4">
              <div className="flex items-center justify-between gap-3 text-fine font-extrabold text-muted">
                <ResetClock />
                <LocaleSwitcher />
              </div>
              <h2 className="mt-2 text-headline leading-tight short:sr-only">{site("name")}</h2>
              {account.status === "signedIn" ? (
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 short:mt-0">
                  <p className="text-fine font-bold text-muted">{shell("phoneUser", { name: account.me.user.username })}</p>
                  <SignOutButton size="compact" />
                </div>
              ) : (
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 short:mt-0">
                  <p className="text-fine font-bold text-muted">{shell("phoneSignIn")}</p>
                  <SignInLink />
                </div>
              )}
              <InstallLink onOpen={close} className="link mt-1 block self-start text-left text-fine font-extrabold" />
            </div>
            <div
              ref={list}
              onPointerDown={() => {
                picked.current = null;
              }}
              onWheel={() => {
                picked.current = null;
              }}
              className="-mx-2 mt-3 flex min-h-0 flex-1 flex-col short:mt-1.5"
            >
              <MenuScroller onScroll={follow} className="px-2 pt-1 pb-3">
                <div className="flex flex-col gap-5">
                  <ul className="grid grid-cols-2 gap-2">
                    <li className="min-w-0">
                      <Link
                        href={PASSPORT_ITEM.href}
                        onClick={close}
                        aria-current={isActive(pathname, PASSPORT_ITEM.href) ? "page" : undefined}
                        className={cn(TOP_LINK, isActive(pathname, PASSPORT_ITEM.href) && "bg-peach")}
                      >
                        <ArtMark name="planet" className="size-10" />
                        <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 hyphens-auto [overflow-wrap:anywhere]">
                          {t("passport")}
                          {isNew(PASSPORT_ITEM.key) && <NewBadge label={t("new")} />}
                        </span>
                      </Link>
                    </li>
                    <li className="min-w-0">
                      <Link
                        href={PHONE_TOP_ENTRY.href}
                        onClick={close}
                        aria-current={PHONE_TOP_ENTRY.id === currentEntry ? "page" : undefined}
                        className={cn(TOP_LINK, PHONE_TOP_ENTRY.id === currentEntry && "bg-peach")}
                      >
                        <ArtMark name={PHONE_TOP_ENTRY.art} className="size-10" />
                        <span className="min-w-0 hyphens-auto [overflow-wrap:anywhere]">{entryLabel(PHONE_TOP_ENTRY)}</span>
                      </Link>
                    </li>
                  </ul>
                  {PHONE_GROUPS.map((entries) => (
                    <AppGroup key={entries.key} id={entries.key} label={groupLabel(entries)}>
                      {entries.entries.map((entry) => (
                        <App
                          key={entry.id}
                          href={entry.href}
                          art={entry.art}
                          label={entryLabel(entry)}
                          active={entry.id === currentEntry}
                          onOpen={close}
                        />
                      ))}
                    </AppGroup>
                  ))}
                  <CommunityApps pathname={pathname} onOpen={close} />
                  <AppGroup id="site" label={site("name")}>
                    {PAGES.map((page) => (
                      <App
                        key={page.key}
                        href={page.href}
                        art={page.art}
                        label={shell(page.label)}
                        active={isActive(pathname, page.href)}
                        onOpen={close}
                      />
                    ))}
                    <OutsideApp
                      href={KOFI_URL}
                      label={shell("menuKofi")}
                      tile="bg-tile-coral text-ink"
                      shade="shadow-[inset_0_-4px_0_rgb(0_0_0/0.12)]"
                      onOpen={close}
                    >
                      <KofiIcon className="size-7" />
                    </OutsideApp>
                    <OutsideApp
                      href={DISCORD_URL}
                      label={shell("menuDiscord")}
                      tile="bg-tile-blue text-ink"
                      shade="shadow-[inset_0_-4px_0_rgb(0_0_0/0.12)]"
                      onOpen={close}
                    >
                      <DiscordIcon className="size-7" />
                    </OutsideApp>
                    {SOCIAL_LINKS.map((link) => {
                      const app = SOCIAL_APPS[link.network];
                      return (
                        <OutsideApp
                          key={link.network}
                          href={link.href}
                          rel="noopener me"
                          label={link.network}
                          tile={app.tile}
                          shade="shadow-[inset_0_-4px_0_rgb(0_0_0/0.18)]"
                          onOpen={close}
                        >
                          <app.icon className="size-7" />
                        </OutsideApp>
                      );
                    })}
                  </AppGroup>
                </div>
              </MenuScroller>
            </div>
            <GroupJumps
              current={group}
              groups={PHONE_GROUPS.map((entry) => ({ key: entry.key, label: groupLabel(entry) }))}
              onJump={jump}
            />
            <div className="on-bar mt-2 flex shrink-0 items-center justify-between rounded-full bg-bar px-2.5 py-1.5 short:mt-1 short:py-0">
              <Link href="/" onClick={close} aria-label={t("home")} className={DOCK}>
                <Icon name="home" />
              </Link>
              <ThemeToggle />
              <Link href="/contribute" onClick={close} aria-label={shell("phoneContribute")} className={DOCK}>
                <Icon name="edit" />
              </Link>
              <Link href="/account" onClick={close} aria-label={shell("phoneAccount")} className={DOCK}>
                <UserRound aria-hidden className="size-5" strokeWidth={2.4} />
              </Link>
              <button type="button" onClick={close} aria-label={s.close} className={cn(DOCK, "cursor-pointer")}>
                <Icon name="close" />
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

function ActiveMenu({ names }: { names: MenuNames }) {
  return <Menu pathname={usePathname()} names={names} />;
}

export default function MoreMenu({ names }: { names: MenuNames }) {
  return (
    <Suspense fallback={<Menu pathname={null} names={names} />}>
      <ActiveMenu names={names} />
    </Suspense>
  );
}
