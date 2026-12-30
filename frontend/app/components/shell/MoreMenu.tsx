"use client";

import { Suspense, useCallback, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { UserRound } from "lucide-react";
import { SignInLink } from "@/app/components/account/AccountButton";
import { SignOutButton } from "@/app/components/account/SignOutButton";
import { useAccount } from "@/app/components/account/account-store";
import { iconButtonClasses } from "@/app/components/ui/Button";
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
import { fittingColumns } from "./label-width";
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
const TILE = "flex size-10 items-center justify-center rounded-[28%]";
const APP_LINK =
  "group/app flex h-full flex-col items-center gap-[5px] rounded-ctl px-px py-px text-center transition-colors duration-150 hover:bg-hover";
const APP_LABEL = "text-micro leading-[1.15] font-bold tracking-tight text-balance [word-break:keep-all]";
const PANEL = "rounded-panel bg-ground-deep px-1 pt-2 pb-1.5";
const PANEL_HEADING = "mb-1 px-2 text-fine leading-tight font-bold text-ink";
const TOP_LINK =
  "flex min-h-12 items-center gap-2 rounded-panel bg-ground-deep px-2 py-1 text-small leading-tight font-bold text-ink transition-colors duration-150 hover:bg-hover";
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
        <ArtMark name={art} className={cn("size-10", active && "outline-2 outline-focus")} />
        <span data-app-label className={APP_LABEL}>{label}</span>
      </Link>
    </li>
  );
}

function AppGroup({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  const observer = useRef<ResizeObserver | null>(null);
  const [columns, setColumns] = useState(4);
  const fit = useCallback((list: HTMLUListElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!list) return;
    const measure = () => setColumns(fittingColumns(list));
    observer.current = new ResizeObserver(measure);
    observer.current.observe(list);
    void document.fonts.ready.then(measure);
  }, []);
  return (
    <section aria-labelledby={`menu-${id}`} className={PANEL}>
      <h3 id={`menu-${id}`} className={PANEL_HEADING}>
        {label}
      </h3>
      <ul ref={fit} className="grid gap-y-1" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {children}
      </ul>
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
        <span data-app-label className={APP_LABEL}>{label}</span>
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
          className="items-end justify-center p-2 sm:items-center lg:items-start lg:justify-end lg:p-0 short:items-center short:p-1.5"
        >
          <div className="on-sheet flex max-h-[calc(100dvh-1rem)] w-full max-w-[26rem] flex-col rounded-[2.25rem] border-[5px] border-bar bg-sheet px-2 pt-2 pb-2 text-ink shadow-pop ring-1 ring-night-line lg:mt-[calc(var(--spacing-header)+0.75rem)] lg:mr-[calc(max(0px,(100vw-80.5rem)/2)+var(--spacing-gutter))] lg:max-h-[calc(100dvh-var(--spacing-header)-2rem)] lg:max-w-[41rem] lg:px-4 lg:pt-4 short:max-h-[calc(100dvh-0.75rem)] short:max-w-[44rem]">
            <h2 className="sr-only">{site("name")}</h2>
            <p className="text-center text-micro font-bold text-muted short:sr-only">
              <ResetClock />
            </p>
            {account.status === "signedIn" && (
              <p className="shrink-0 truncate px-6 text-center text-micro font-bold text-muted">
                {shell("phoneUser", { name: account.me.user.username })}
              </p>
            )}
            <div className="flex items-center justify-between gap-2 px-3">
              {account.status === "signedIn" ? <SignOutButton size="compact" /> : <SignInLink />}
              <LocaleSwitcher className="inline-flex shrink-0" />
            </div>
            <div className="mt-2 flex min-h-0 flex-1 flex-col">
              <MenuScroller className="pb-2">
                <div className="flex flex-col gap-1.5">
                  <ul className="grid grid-cols-2 gap-1.5">
                    <li className="min-w-0">
                      <Link
                        href={PASSPORT_ITEM.href}
                        onClick={close}
                        aria-current={isActive(pathname, PASSPORT_ITEM.href) ? "page" : undefined}
                        className={cn(TOP_LINK, isActive(pathname, PASSPORT_ITEM.href) && "shadow-[inset_0_0_0_3px_var(--c-focus)]")}
                      >
                        <ArtMark name="planet" className="size-9" />
                        <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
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
                        className={cn(TOP_LINK, PHONE_TOP_ENTRY.id === currentEntry && "shadow-[inset_0_0_0_3px_var(--c-focus)]")}
                      >
                        <ArtMark name={PHONE_TOP_ENTRY.art} className="size-9" />
                        <span className="min-w-0">{entryLabel(PHONE_TOP_ENTRY)}</span>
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
                      <KofiIcon className="size-6" />
                    </OutsideApp>
                    <OutsideApp
                      href={DISCORD_URL}
                      label={shell("menuDiscord")}
                      tile="bg-tile-blue text-ink"
                      shade="shadow-[inset_0_-4px_0_rgb(0_0_0/0.12)]"
                      onOpen={close}
                    >
                      <DiscordIcon className="size-6" />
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
                          <app.icon className="size-6" />
                        </OutsideApp>
                      );
                    })}
                  </AppGroup>
                  <InstallLink onOpen={close} className="link min-h-11 self-center px-3 text-fine font-bold" />
                </div>
              </MenuScroller>
            </div>
            <div className="on-bar flex shrink-0 items-center justify-between rounded-full bg-bar px-3 py-1 short:py-0">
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
