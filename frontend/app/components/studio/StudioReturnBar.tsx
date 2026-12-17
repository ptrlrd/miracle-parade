"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAccount } from "@/app/components/account/account-store";
import { buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { signInHref } from "@/lib/editor-api";
import type { StudioReturn } from "@/lib/studio-return";

export function StudioReturnBar({ target, applied }: { target: StudioReturn | null; applied: boolean }) {
  const t = useTranslations("studio");
  const account = useAccount();
  const pathname = usePathname();
  if (!target && !applied) return null;
  const signedIn = account.status === "signedIn";
  const signedOut = account.status === "signedOut";
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-ctl bg-note px-3 py-2 text-small">
      {applied && (
        <p role="status" className="min-w-0 max-w-measure">
          <span className="font-bold">{t("draft.applied")}</span>{" "}
          {signedIn ? t("draft.appliedSignedIn") : t("draft.appliedLocal")}
          {signedOut && (
            <>
              {" "}
              <a
                rel="nofollow"
                href={signInHref(pathname || "/account")}
                onClick={(event) => {
                  event.currentTarget.href = signInHref(window.location.pathname + window.location.search);
                }}
                className="link font-bold"
              >
                {t("draft.signIn")}
              </a>
            </>
          )}
        </p>
      )}
      {target && (
        <Link
          href={target.path}
          className={applied ? buttonClasses({ variant: "primary", size: "compact" }) : "link inline-flex min-h-11 items-center font-bold"}
        >
          {t(`return.${target.label}`)}
        </Link>
      )}
      {applied && !target && signedIn && (
        <Link href="/account#character" className="link inline-flex min-h-11 items-center font-bold">
          {t("draft.seeAccount")}
        </Link>
      )}
    </div>
  );
}
