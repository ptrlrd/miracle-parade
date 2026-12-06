"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { refreshAccount, signOut, useAccount } from "@/app/components/account/account-store";
import { Button, buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { signInHref, type Me } from "@/lib/editor-api";
import { Notice } from "./shared";

export type ContributeTab = "naming" | "new" | "guide" | "mine" | "review";

const TABS: { key: ContributeTab; href: string }[] = [
  { key: "naming", href: "/contribute" },
  { key: "new", href: "/contribute/new" },
  { key: "guide", href: "/contribute/guide" },
  { key: "mine", href: "/contribute/mine" },
  { key: "review", href: "/contribute/review" },
];

const TAB =
  "rounded-t-ctl px-3.5 pt-[0.4375rem] pb-[0.5625rem] font-display text-base leading-tight font-extrabold whitespace-nowrap sm:px-[1.125rem]";

function SignInButton() {
  const t = useTranslations("editor");
  return (
    <a
      href={signInHref("/contribute")}
      onClick={(event) => {
        event.currentTarget.href = signInHref(window.location.pathname + window.location.search);
      }}
      className={buttonClasses()}
    >
      {t("signIn")}
    </a>
  );
}

function AccountLine({ me }: { me: Me }) {
  const t = useTranslations("editor");
  const [leaving, setLeaving] = useState(false);
  return (
    <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-small">
      <span>
        {t.rich("signedInAs", {
          name: me.user.username,
          b: (chunks) => <b className="font-extrabold">{chunks}</b>,
        })}
      </span>
      <span className="rounded-full bg-panel-edge px-2 text-fine leading-5 font-extrabold">
        {t(`role.${me.user.role}`)}
      </span>
      <Button
        variant="quiet"
        size="sm"
        disabled={leaving}
        onClick={() => {
          setLeaving(true);
          void signOut().finally(() => setLeaving(false));
        }}
      >
        {t("signOut")}
      </Button>
    </p>
  );
}

export function ContributeFrame({
  tab,
  title,
  back,
  children,
}: {
  tab?: ContributeTab;
  title?: ReactNode;
  back?: ReactNode;
  children: (me: Me) => ReactNode;
}) {
  const t = useTranslations("editor");
  const account = useAccount({ eager: true });
  const me = account.status === "signedIn" ? account.me : null;
  const editor = me?.permissions.edit ? me : null;

  let body: ReactNode;
  if (account.status === "idle" || account.status === "loading") {
    body = <p className="text-muted">{t("loading")}</p>;
  } else if (account.status === "unavailable") {
    body = (
      <div className="flex max-w-[68ch] flex-col items-start gap-3">
        <h2>{t("unavailableTitle")}</h2>
        <p>{t("unavailableBody")}</p>
        <Button variant="secondary" onClick={() => void refreshAccount()}>
          {t("retry")}
        </Button>
      </div>
    );
  } else if (account.status === "signedOut") {
    body = (
      <div className="flex max-w-[68ch] flex-col items-start gap-3">
        <p className="text-lead">{t("lead")}</p>
        <p>{t("signInLead")}</p>
        <SignInButton />
      </div>
    );
  } else if (!editor) {
    body = (
      <div className="flex max-w-[68ch] flex-col items-start gap-3">
        <AccountLine me={me!} />
        <Notice>{t("readerTitle")}</Notice>
        <p>{t("readerBody")}</p>
      </div>
    );
  } else {
    body = (
      <>
        <AccountLine me={editor} />
        <div className="mt-5">{children(editor)}</div>
      </>
    );
  }

  return (
    <div className="container-page pt-5 sm:pt-8">
      {editor && (
        <nav
          aria-label={t("title")}
          className="on-sheet relative z-[1] -mb-1 flex items-end gap-1.5 overflow-x-auto px-4 sm:-mb-[5px] sm:px-[1.625rem]"
        >
          {TABS.filter((item) => item.key !== "review" || editor.permissions.review).map((item) => (
            <Link
              key={item.key}
              href={item.href}
              aria-current={item.key === tab ? "page" : undefined}
              className={cn(
                TAB,
                item.key === tab
                  ? "bg-sheet-border text-ink"
                  : "bg-panel-edge text-ink hover:brightness-105",
              )}
            >
              {t(`tabs.${item.key}`)}
            </Link>
          ))}
        </nav>
      )}
      <div className="sheet p-4 sm:p-[1.625rem]">
        {back && <p className="mb-2 text-small">{back}</p>}
        <h1 className="mb-3">{title ?? t("title")}</h1>
        {body}
      </div>
    </div>
  );
}
