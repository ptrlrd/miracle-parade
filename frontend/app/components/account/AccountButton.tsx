"use client";

import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { UserRound } from "lucide-react";
import { buttonClasses, iconButtonClasses } from "@/app/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { signInHref } from "@/lib/editor-api";
import { useActualPath } from "@/lib/use-actual-path";
import { signInPath } from "@/lib/visible-path";
import { useAccount } from "./account-store";

function SignInHere({ className }: { className?: string }) {
  const t = useTranslations("account");
  const actual = useActualPath();
  const pathname = signInPath(usePathname() || "/account", actual);
  return (
    <a key={actual} rel="nofollow" href={signInHref(pathname)} className={cn(buttonClasses({ size: "compact" }), className)}>
      {t("signIn")}
    </a>
  );
}

export function SignInLink({ className }: { className?: string }) {
  const t = useTranslations("account");
  return (
    <Suspense
      fallback={
        <Link href="/account" className={cn(buttonClasses({ size: "compact" }), className)}>
          {t("signIn")}
        </Link>
      }
    >
      <SignInHere className={className} />
    </Suspense>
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
  return <SignInLink className={className} />;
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
