"use client";

import { Suspense, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import ThemeToggle from "@/app/components/ThemeToggle";
import { iconButtonClasses } from "@/app/components/ui/Button";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { Icon } from "./icons";
import LocaleSwitcher from "./LocaleSwitcher";
import Modal from "./Modal";
import { COMMUNITY_NAV, DATABASE_NAV, isActive, NAV_ITEMS } from "./nav";
import { useShellStrings } from "./strings";

const ITEMS = [
  NAV_ITEMS[0],
  ...DATABASE_NAV.filter((item) => item.key === "clothing"),
  ...COMMUNITY_NAV,
];

function Menu({ pathname }: { pathname: string | null }) {
  const t = useTranslations("nav");
  const theme = useTranslations("theme");
  const s = useShellStrings();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 80rem)");
    const onChange = () => {
      if (desktop.matches) setOpen(false);
    };
    desktop.addEventListener("change", onChange);
    return () => desktop.removeEventListener("change", onChange);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={s.menu}
        className={cn(iconButtonClasses(), "xl:hidden")}
      >
        <Icon name="menu" />
      </button>
      {open && (
        <Modal onClose={() => setOpen(false)} label={s.menu} className="items-end justify-center">
          <div className="sheet max-h-[85dvh] w-full max-w-xl overflow-y-auto rounded-b-none border-b-0 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-none">
            <div className="flex items-center justify-between">
              <h2 className="text-subhead">{s.menu}</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={s.close}
                className={iconButtonClasses()}
              >
                <Icon name="close" />
              </button>
            </div>
            <ul className="mt-2 flex flex-col gap-1.5">
              {ITEMS.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-12 items-center gap-3 rounded-ctl px-3.5 font-display text-lead font-extrabold",
                        active ? "bg-action text-action-ink" : "bg-panel text-ink",
                      )}
                    >
                      <Icon name={item.key} />
                      <span className="flex-1">{t(item.key)}</span>
                      {active ? <Icon name="check" /> : <Icon name="chevron" className="size-4 text-muted" />}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 flex min-h-12 items-center justify-between gap-3 px-1">
              <span className="flex items-center gap-3">
                <Icon name="globe" />
                {t("language")}
              </span>
              <LocaleSwitcher />
            </div>
            <div className="flex min-h-12 items-center justify-between gap-3 px-1">
              <span>{theme("label")}</span>
              <ThemeToggle />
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
