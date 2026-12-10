"use client";

import { useTranslations } from "next-intl";
import { UserRound } from "lucide-react";
import { Icon } from "@/app/components/shell/icons";
import { iconButtonClasses } from "@/app/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { useAccount } from "./account-store";

export default function AccountButton({ className }: { className?: string }) {
  const t = useTranslations("editor");
  return (
    <Link
      href="/contribute"
      aria-label={t("title")}
      title={t("title")}
      className={cn(iconButtonClasses(), className)}
    >
      <Icon name="edit" />
    </Link>
  );
}

export function SignInButton({ className }: { className?: string }) {
  const t = useTranslations("account");
  const account = useAccount();
  const name = account.status === "signedIn" ? account.me.user.username : "";
  if (name) {
    return (
      <Link
        href="/account"
        aria-label={t("yours", { name })}
        title={t("yours", { name })}
        className={cn(iconButtonClasses(), "font-display text-lead font-extrabold uppercase", className)}
      >
        <span aria-hidden>{[...name][0]}</span>
      </Link>
    );
  }
  return (
    <Link
      href="/account"
      className={cn(
        "inline-flex min-h-10 items-center rounded-full bg-[var(--horn,var(--action))] px-3.5 font-display text-small font-extrabold whitespace-nowrap text-[var(--horn-ink,var(--action-ink))] hover:bg-[var(--horn-press,var(--action))]",
        className,
      )}
    >
      {t("signIn")}
    </Link>
  );
}

export function AccountIconLink({ className }: { className?: string }) {
  const t = useTranslations("account");
  const account = useAccount();
  const name = account.status === "signedIn" ? account.me.user.username : "";
  const label = name ? t("yours", { name }) : t("open");
  return (
    <Link
      href="/account"
      aria-label={label}
      title={label}
      className={cn(
        iconButtonClasses(),
        name && "font-display text-lead font-extrabold uppercase",
        className,
      )}
    >
      {name ? (
        <span aria-hidden>{[...name][0]}</span>
      ) : (
        <UserRound aria-hidden className="size-5" strokeWidth={2.4} />
      )}
    </Link>
  );
}
