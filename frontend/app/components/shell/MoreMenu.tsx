"use client";

import { Suspense, useCallback, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { useAccount } from "@/app/components/account/account-store";
import { iconButtonClasses } from "@/app/components/ui/Button";
import { InstallLink } from "@/app/components/install/InstallLink";
import { Link, usePathname } from "@/i18n/navigation";
import ThemeToggle from "@/app/components/ThemeToggle";
import { cn } from "@/lib/cn";
import { communitySectionHref } from "@/lib/community";
import { DISCORD_URL, KOFI_URL, SOCIAL_LINKS } from "@/lib/site";
import { useResetHour } from "@/app/components/server/server-store";
import { countdown, secondsUntilReset } from "@/lib/daily-reset";
import { useCommunitySections } from "./community-sections";
import { DiscordIcon, Icon, InstagramIcon, KofiIcon, TikTokIcon, XIcon, YouTubeIcon } from "./icons";
import LocaleSwitcher from "./LocaleSwitcher";
import Modal from "./Modal";
import { isActive, isNew, NAV_ITEMS } from "./nav";
import { NewBadge } from "./NewBadge";
import { SectionArt } from "./SectionArt";
import { useShellStrings } from "./strings";

const APPS = NAV_ITEMS.filter((item) => item.key !== "home");
const SOCIAL_APPS = {
  X: { icon: XIcon, tile: "bg-[#0f1419] text-white" },
  Instagram: {
    icon: InstagramIcon,
    tile: "bg-[radial-gradient(circle_at_30%_110%,#fdd65b_0%,#f9844a_28%,#e8336f_55%,#8a3ab9_85%)] text-white",
  },
  TikTok: { icon: TikTokIcon, tile: "bg-[#111111] text-white" },
  YouTube: { icon: YouTubeIcon, tile: "bg-[#ff0033] text-white" },
};
const PAGES = [
  { key: "about", href: "/about", icon: "about", label: "menuAbout", tile: "bg-tile-plum" },
  { key: "api", href: "/developers", icon: "api", label: "menuApi", tile: "bg-tile-green" },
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
  return (
    <span className="tabular-nums">
      {t("phoneReset", { time: countdown(secondsUntilReset(second * 1000, resetHour)) })}
    </span>
  );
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
          <span className="line-clamp-2 max-w-full font-display text-fine leading-tight font-extrabold break-words">
            {section.name}
          </span>
        </Link>
      </li>
    );
  });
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
        <Modal onClose={close} label={s.menu} className="items-end justify-center p-3 sm:items-center">
          <div className="on-sheet flex max-h-[92dvh] w-full max-w-[23rem] flex-col rounded-[2.75rem] border-[6px] border-bar bg-sheet px-5 pt-5 pb-4 text-ink shadow-[0_10px_0_var(--edge)]">
            <div className="flex items-center justify-between gap-3 text-fine font-extrabold text-muted">
              <ResetClock />
              <LocaleSwitcher />
            </div>
            <h2 className="mt-2 text-headline leading-tight">{site("name")}</h2>
            <p className="text-fine font-bold text-muted">
              {account.status === "signedIn" ? (
                shell("phoneUser", { name: account.me.user.username })
              ) : (
                <Link href="/account" onClick={close} className="link">
                  {shell("phoneSignIn")}
                </Link>
              )}
            </p>
            <InstallLink onOpen={close} className="link mt-1 block self-start text-left text-fine font-extrabold" />
            <div className="relative mt-3 flex min-h-0 flex-1 flex-col">
              <div
                ref={apps}
                onScroll={(event) => measure(event.currentTarget)}
                className="-mx-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-1 pb-2"
              >
            <ul className="grid grid-cols-4 gap-x-2 gap-y-3.5">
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
                        <SectionArt
                          section={item.key}
                          className={cn(
                            "size-[3.75rem] rounded-[1.25rem] transition-transform duration-150 group-hover/app:-translate-y-0.5",
                            active && "outline-[3px] outline-offset-2 outline-action-press",
                          )}
                        />
                        {isNew(item.key) && (
                          <NewBadge decorative label={t("new")} className="absolute -top-1.5 -right-3" />
                        )}
                      </span>
                      <span className="line-clamp-2 max-w-full font-display text-fine leading-tight font-extrabold">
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
                      <span
                        className={cn(
                          "flex size-[3.75rem] items-center justify-center rounded-[1.25rem] text-ink shadow-[inset_0_-4px_0_rgb(0_0_0/0.12)] transition-transform duration-150 group-hover/app:-translate-y-0.5",
                          page.tile,
                          active && "outline-[3px] outline-offset-2 outline-action-press",
                        )}
                      >
                        <Icon name={page.icon} className="size-7" />
                      </span>
                      <span className="line-clamp-2 max-w-full font-display text-fine leading-tight font-extrabold">
                        {shell(page.label)}
                      </span>
                    </Link>
                  </li>
                );
              })}
              <li className="min-w-0">
                <a
                  href={KOFI_URL}
                  target="_blank"
                  rel="noopener"
                  onClick={close}
                  className="group/app flex flex-col items-center gap-1.5 rounded-ctl text-center"
                >
                  <span className={cn("flex size-[3.75rem] items-center justify-center rounded-[1.25rem] text-ink shadow-[inset_0_-4px_0_rgb(0_0_0/0.12)] transition-transform duration-150 group-hover/app:-translate-y-0.5", "bg-tile-coral")}>
                    <KofiIcon className="size-7" />
                  </span>
                  <span className="line-clamp-2 max-w-full font-display text-fine leading-tight font-extrabold">
                    {shell("menuKofi")}
                  </span>
                </a>
              </li>
              <li className="min-w-0">
                <a
                  href={DISCORD_URL}
                  target="_blank"
                  rel="noopener"
                  onClick={close}
                  className="group/app flex flex-col items-center gap-1.5 rounded-ctl text-center"
                >
                  <span className={cn("flex size-[3.75rem] items-center justify-center rounded-[1.25rem] text-ink shadow-[inset_0_-4px_0_rgb(0_0_0/0.12)] transition-transform duration-150 group-hover/app:-translate-y-0.5", "bg-tile-blue")}>
                    <DiscordIcon className="size-7" />
                  </span>
                  <span className="line-clamp-2 max-w-full font-display text-fine leading-tight font-extrabold">
                    {shell("menuDiscord")}
                  </span>
                </a>
              </li>
              {SOCIAL_LINKS.map((link) => {
                const app = SOCIAL_APPS[link.network];
                return (
                  <li key={link.network} className="min-w-0">
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noopener me"
                      onClick={close}
                      aria-label={shell("footerSocialOn", { network: link.network })}
                      className="group/app flex flex-col items-center gap-1.5 rounded-ctl text-center"
                    >
                      <span
                        className={cn(
                          "flex size-[3.75rem] items-center justify-center rounded-[1.25rem] shadow-[inset_0_-4px_0_rgb(0_0_0/0.18)] transition-transform duration-150 group-hover/app:-translate-y-0.5",
                          app.tile,
                        )}
                      >
                        <app.icon className="size-7" />
                      </span>
                      <span aria-hidden className="line-clamp-2 max-w-full font-display text-fine leading-tight font-extrabold">
                        {link.network}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
              </div>
              {more && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-sheet to-transparent pt-8 pb-0.5"
                >
                  <span className="flex size-8 animate-bounce items-center justify-center rounded-full bg-bar text-snow shadow-drop">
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
                <Icon name="neighbors" />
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
