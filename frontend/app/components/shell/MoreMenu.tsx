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
import LocaleSwitcher from "./LocaleSwitcher";
import Modal from "./Modal";
import { isActive, isNew, NAV_ITEMS, PASSPORT_ITEM, type NavItemKey } from "./nav";
import { NewBadge } from "./NewBadge";
import { SectionArt, type ArtKey } from "./SectionArt";
import { ArtMark } from "@/app/components/icons/ArtMark";
import { useShellStrings } from "./strings";

const APPS: { key: NavItemKey | typeof PASSPORT_ITEM.key; href: string }[] = NAV_ITEMS.filter((item) => item.key !== "home").flatMap((item) =>
  item.key === "market" ? [item, PASSPORT_ITEM] : [item],
);
const appArt = (active: boolean) =>
  cn(
    "size-[3.75rem] rounded-[1.25rem] transition-transform duration-150 group-hover/app:-translate-y-0.5",
    active && "outline-[3px] outline-offset-2 outline-action-press",
  );
const SOCIAL_APPS = {
  X: { icon: XIcon, tile: "bg-social-x text-snow" },
  Instagram: { icon: InstagramIcon, tile: "bg-(image:--social-instagram) text-snow" },
  TikTok: { icon: TikTokIcon, tile: "bg-social-tiktok text-snow" },
  YouTube: { icon: YouTubeIcon, tile: "bg-social-youtube text-snow" },
};
const TILE =
  "flex size-[3.75rem] items-center justify-center rounded-[1.25rem] transition-transform duration-150 group-hover/app:-translate-y-0.5";
const APP_LINK = "group/app flex flex-col items-center gap-1.5 rounded-ctl text-center";
const APP_LABEL = "line-clamp-3 max-w-full font-display text-fine leading-tight font-extrabold hyphens-auto [overflow-wrap:anywhere]";
const PAGES = [
  { key: "about", href: "/about", art: "book", label: "menuAbout" },
  { key: "api", href: "/developers", art: "code", label: "menuApi" },
] as const;
const DOCK =
  "inline-flex size-11 items-center justify-center rounded-full text-ink transition-colors duration-150 hover:bg-raise";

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

function CommunityApps({ pathname, onOpen }: { pathname: string | null; onOpen: () => void }) {
  const sections = useCommunitySections();
  return sections.map((section) => {
    const href = communitySectionHref(section.slug);
    const active = isActive(pathname, href);
    return (
      <li key={`community-${section.slug}`} className="min-w-0">
        <Link
          href={href}
          onClick={onOpen}
          aria-current={active ? "page" : undefined}
          className="group/app flex flex-col items-center gap-1.5 rounded-ctl text-center"
        >
          <SectionArt
            section="community"
            className={cn(
              "size-[3.75rem] rounded-[1.25rem] transition-transform duration-150 group-hover/app:-translate-y-0.5",
              active && "outline-[3px] outline-offset-2 outline-action-press",
            )}
          />
          <span className={APP_LABEL}>{section.name}</span>
        </Link>
      </li>
    );
  });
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

function Menu({ pathname }: { pathname: string | null }) {
  const t = useTranslations("nav");
  const shell = useTranslations("shell");
  const site = useTranslations("site");
  const s = useShellStrings();
  const account = useAccount();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const observer = useRef<ResizeObserver | null>(null);
  const [more, setMore] = useState(false);
  const measure = (list: HTMLElement) =>
    setMore(list.scrollHeight - list.scrollTop - list.clientHeight > 8);
  const apps = useCallback((list: HTMLDivElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!list) return;
    observer.current = new ResizeObserver(() => measure(list));
    observer.current.observe(list);
    if (list.firstElementChild) observer.current.observe(list.firstElementChild);
  }, []);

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
          className="items-end justify-center p-3 sm:items-center lg:items-start lg:justify-end lg:p-0"
        >
          <div className="on-sheet flex max-h-[92dvh] w-full max-w-[23rem] flex-col rounded-[2.75rem] border-[6px] border-bar bg-sheet px-5 pt-5 pb-4 text-ink shadow-[0_10px_0_var(--edge)] lg:mt-[calc(var(--spacing-header)+0.75rem)] lg:mr-[calc(max(0px,(100vw-80.5rem)/2)+var(--spacing-gutter))] lg:max-h-[calc(100dvh-var(--spacing-header)-2rem)] lg:max-w-[36rem] xl:max-w-[41rem] lg:rounded-[2.25rem] lg:px-6 lg:pt-6">
            <div className="flex items-center justify-between gap-3 text-fine font-extrabold text-muted">
              <ResetClock />
              <LocaleSwitcher />
            </div>
            <h2 className="mt-2 text-headline leading-tight">{site("name")}</h2>
            {account.status === "signedIn" ? (
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <p className="text-fine font-bold text-muted">{shell("phoneUser", { name: account.me.user.username })}</p>
                <SignOutButton size="compact" />
              </div>
            ) : (
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <p className="text-fine font-bold text-muted">{shell("phoneSignIn")}</p>
                <SignInLink />
              </div>
            )}
            <InstallLink onOpen={close} className="link mt-1 block self-start text-left text-fine font-extrabold" />
            <div className="relative mt-3 flex min-h-0 flex-1 flex-col">
              <div
                ref={apps}
                onScroll={(event) => measure(event.currentTarget)}
                className="-mx-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-1 pb-2"
              >
            <ul className="grid grid-cols-4 gap-x-2 gap-y-3.5 lg:grid-cols-6 lg:gap-x-3 lg:gap-y-4 xl:grid-cols-7">
              {APPS.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <li key={item.key} className="min-w-0">
                    <Link
                      href={item.href}
                      onClick={close}
                      aria-current={active ? "page" : undefined}
                      className="group/app flex flex-col items-center gap-1.5 rounded-ctl text-center"
                    >
                      <span className="relative">
                        {item.key === PASSPORT_ITEM.key ? (
                          <ArtMark name="planet" className={appArt(active)} />
                        ) : (
                          <SectionArt section={item.key as ArtKey} className={appArt(active)} />
                        )}
                        {isNew(item.key) && (
                          <NewBadge decorative label={t("new")} className="absolute -top-1.5 -right-3" />
                        )}
                      </span>
                      <span className={APP_LABEL}>
                        {t(item.key)}
                        {isNew(item.key) && <span className="sr-only">, {t("new")}</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
              <CommunityApps pathname={pathname} onOpen={close} />
              {PAGES.map((page) => {
                const active = isActive(pathname, page.href);
                return (
                  <li key={page.key} className="min-w-0">
                    <Link
                      href={page.href}
                      onClick={close}
                      aria-current={active ? "page" : undefined}
                      className="group/app flex flex-col items-center gap-1.5 rounded-ctl text-center"
                    >
                      <ArtMark
                        name={page.art}
                        className={cn(
                          "size-[3.75rem] rounded-[1.25rem] transition-transform duration-150 group-hover/app:-translate-y-0.5",
                          active && "outline-[3px] outline-offset-2 outline-action-press",
                        )}
                      />
                      <span className={APP_LABEL}>{shell(page.label)}</span>
                    </Link>
                  </li>
                );
              })}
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
            </ul>
              </div>
              {more && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-sheet to-transparent pt-8 pb-0.5"
                >
                  <span className="flex size-8 items-center justify-center rounded-full bg-bar text-snow shadow-drop">
                    <Icon name="chevron" className="size-4 rotate-90" />
                  </span>
                </span>
              )}
            </div>
            <div className="on-bar mt-3 flex shrink-0 items-center justify-between rounded-full bg-bar px-2.5 py-1.5">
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

function ActiveMenu() {
  return <Menu pathname={usePathname()} />;
}

export default function MoreMenu() {
  return (
    <Suspense fallback={<Menu pathname={null} />}>
      <ActiveMenu />
    </Suspense>
  );
}
