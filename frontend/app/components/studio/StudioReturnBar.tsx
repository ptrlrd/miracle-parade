"use client";

import { cn } from "@/lib/cn";
import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAccount } from "@/app/components/account/account-store";
import { buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { signInHref, signInHrefAt } from "@/lib/editor-api";
import { WEAR_EVENT, type StudioReturn } from "@/lib/studio-return";

function subscribeToLocation(onChange: () => void): () => void {
  window.addEventListener(WEAR_EVENT, onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener(WEAR_EVENT, onChange);
    window.removeEventListener("popstate", onChange);
  };
}

function currentSignInHref(): string {
  return signInHrefAt(window.location);
}

export function StudioReturnBar({ target, applied }: { target: StudioReturn | null; applied: boolean }) {
  const t = useTranslations("studio");
  const account = useAccount();
  const pathname = usePathname();
  const signIn = useSyncExternalStore(subscribeToLocation, currentSignInHref, () => signInHref(pathname || "/account"));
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
                href={signIn}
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
          className={applied ? cn(buttonClasses({ variant: "primary", size: "compact" }), "min-h-11") : "link inline-flex min-h-11 items-center font-bold"}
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
