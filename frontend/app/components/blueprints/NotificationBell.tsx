"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Bell } from "lucide-react";
import { iconButtonClasses } from "@/app/components/ui";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Link } from "@/i18n/navigation";
import { BLUEPRINTS_PATH, creatorHref, type SiteNotification } from "@/lib/blueprints";
import { cn } from "@/lib/cn";
import { editorApi } from "@/lib/editor-api";
import { setUnread, useSocial } from "./social-store";

export function NotificationBell({ className }: { className?: string }) {
  const t = useTranslations("blueprintSocial");
  const uid = useId();
  const format = useSiteFormatter();
  const social = useSocial();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<SiteNotification[] | null>(null);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function away(event: PointerEvent) {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  if (social.status !== "ready") return null;
  const unread = social.me.unread;

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (!next) return;
    setFailed(false);
    try {
      const found = await editorApi.notifications();
      setItems(found.items);
      if (found.unread > 0) {
        await editorApi.readNotifications();
        setUnread(0);
      }
    } catch {
      setFailed(true);
    }
  }

  function line(item: SiteNotification): string {
    const name = item.by?.name ?? t("someone");
    const title = item.blueprint?.title ?? "";
    return t(`notice.${item.kind}`, { name, title });
  }

  function target(item: SiteNotification): string {
    if (item.kind === "follow" && item.by) return creatorHref(item.by.handle);
    if (item.blueprint) return `${BLUEPRINTS_PATH}/${item.blueprint.id}`;
    return BLUEPRINTS_PATH;
  }

  return (
    <div ref={box} className={cn("relative", unread === 0 && !open && "max-sm:hidden", className)}>
      <button
        type="button"
        aria-label={unread > 0 ? t("notificationsUnread", { count: unread }) : t("notifications")}
        title={t("notifications")}
        aria-expanded={open}
        aria-controls={`${uid}-list`}
        onClick={toggle}
        className={cn(iconButtonClasses(), "relative")}
      >
        <Bell aria-hidden className="size-5" strokeWidth={2.4} />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-danger px-1 text-[0.7rem] leading-5 font-extrabold text-snow tabular-nums">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div
          id={`${uid}-list`}
          className="on-sheet absolute top-full right-0 z-drop mt-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-panel border-4 border-sheet-border bg-sheet p-2 text-left text-ink shadow-pop"
        >
          <p className="px-2 pt-1 pb-2 font-display text-lead font-extrabold">{t("notifications")}</p>
          {failed && <p className="px-2 pb-2 text-small text-muted">{t("notificationsUnreachable")}</p>}
          {!failed && !items && <p className="px-2 pb-2 text-small text-muted">{t("loading")}</p>}
          {items && items.length === 0 && <p className="px-2 pb-2 text-small text-muted">{t("noNotifications")}</p>}
          {items && items.length > 0 && (
            <ul className="flex max-h-[min(24rem,calc(100dvh-9rem))] flex-col overflow-y-auto overscroll-contain">
              {items.map((item) => (
                <li key={item.id}>
                  <Link
                    href={target(item)}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex flex-col gap-0.5 rounded-ctl px-2 py-2 hover:bg-panel",
                      !item.read && "bg-note",
                    )}
                  >
                    <span className="text-small leading-snug">{line(item)}</span>
                    {item.comment && <span className="truncate text-fine text-muted">“{item.comment}”</span>}
                    <time dateTime={item.at} className="text-fine text-muted">
                      {format.dateTime(new Date(item.at), { dateStyle: "medium", timeStyle: "short" })}
                    </time>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
