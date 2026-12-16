"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { Tag } from "@/app/components/ui";
import { ASK_REPORTS_CHANGED, editorApi, type Me } from "@/lib/editor-api";
import { AccountAvatar } from "./AccountAvatar";

export function useOpenReports(isAdmin: boolean): number {
  const [open, setOpen] = useState(0);
  useEffect(() => {
    if (!isAdmin) return;
    let current = true;
    const load = () =>
      editorApi
        .askReportsOpen()
        .then((found) => {
          if (current) setOpen(found.open);
        })
        .catch(() => undefined);
    void load();
    window.addEventListener(ASK_REPORTS_CHANGED, load);
    return () => {
      current = false;
      window.removeEventListener(ASK_REPORTS_CHANGED, load);
    };
  }, [isAdmin]);
  return open;
}

export function AccountHeader({
  me,
  title,
  lead,
}: {
  me: Me | null;
  title: string;
  lead?: string;
}) {
  const e = useTranslations("editor");
  return (
    <header className="flex min-w-0 items-center gap-3.5 sm:gap-4">
      {me ? (
        <AccountAvatar user={me.user} className="size-14 text-headline sm:size-16" />
      ) : (
        <TitleMark name="planet" />
      )}
      <div className="min-w-0">
        <h1>{title}</h1>
        {me && (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 break-words">
              {lead ??
                e.rich("signedInAs", {
                  name: me.user.username,
                  b: (chunks) => <b className="font-extrabold">{chunks}</b>,
                })}
            </span>
            <Tag>{e(`role.${me.user.role}`)}</Tag>
          </p>
        )}
      </div>
    </header>
  );
}

export function AccountLoading({ label }: { label: string }) {
  return (
    <div aria-busy className="mt-6 flex flex-col gap-4">
      <p className="sr-only" role="status">
        {label}
      </p>
      <div className="h-[3.25rem] w-full max-w-md rounded-[1.75rem] bg-panel" />
      <div className="h-40 w-full max-w-[44rem] rounded-panel bg-panel" />
    </div>
  );
}
