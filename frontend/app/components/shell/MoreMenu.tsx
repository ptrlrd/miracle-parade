"use client";

import { Suspense, useCallback, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { UserRound } from "lucide-react";
import { SignInLink } from "@/app/components/account/AccountButton";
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
import { isActive, isNew, NAV_ITEMS } from "./nav";
import { NewBadge } from "./NewBadge";
import { SectionArt } from "./SectionArt";
import { ArtMark } from "@/app/components/icons/ArtMark";
import { useShellStrings } from "./strings";

const APPS = NAV_ITEMS.filter((item) => item.key !== "home");
const SOCIAL_ICON = { X: XIcon, Instagram: InstagramIcon, TikTok: TikTokIcon, YouTube: YouTubeIcon };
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
            {account.status === "signedIn" ? (
              <p className="text-fine font-bold text-muted">{shell("phoneUser", { name: account.me.user.username })}</p>
            ) : (
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <p className="text-fine font-bold text-muted">{shell("phoneSignIn")}</p>
                <SignInLink />
              </div>
            )}
            <InstallLink onOpen={close} className="link mt-1 block self-start text-left text-fine font-extrabold" />
            <div className="relative mt-3 flex min-h-0 flex-1 flex-col lg:hidden">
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
            <div className="mt-3 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 text-fine font-extrabold">
              <a href={DISCORD_URL} target="_blank" rel="noopener" onClick={close} className="link inline-flex min-h-11 items-center gap-1.5 lg:hidden">
                <DiscordIcon className="size-4" />
                {shell("menuDiscord")}
              </a>
              <a href={KOFI_URL} target="_blank" rel="noopener" onClick={close} className="link inline-flex min-h-11 items-center gap-1.5 lg:hidden">
                <KofiIcon className="size-4" />
                {shell("menuKofi")}
              </a>
              <ul aria-label={shell("footerSocial")} className="flex items-center gap-1.5 lg:ml-0">
                {SOCIAL_LINKS.map((link) => {
                  const Glyph = SOCIAL_ICON[link.network];
                  return (
                    <li key={link.network}>
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener me"
                        onClick={close}
                        aria-label={shell("footerSocialOn", { network: link.network })}
                        title={shell("footerSocialOn", { network: link.network })}
                        className="flex size-11 items-center justify-center rounded-full border-2 border-rule-strong bg-raise text-ink transition-colors duration-150 hover:border-action-press hover:bg-action hover:text-action-ink"
                      >
                        <Glyph className="size-5" />
                      </a>
                    </li>
                  );
                })}
              </ul>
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
