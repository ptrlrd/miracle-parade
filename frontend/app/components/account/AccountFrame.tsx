"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { PageBand } from "@/app/components/shell/PageBand";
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

export function AccountBand({
  me,
  title,
  lead,
  action,
  waiting = false,
}: {
  me: Me | null;
  title: string;
  lead?: ReactNode;
  action?: ReactNode;
  waiting?: boolean;
}) {
  const e = useTranslations("editor");
  return (
    <PageBand
      title={title}
      lead={
        me ? (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 break-words">
              {lead ??
                e.rich("signedInAs", {
                  name: me.user.username,
                  b: (chunks) => <b className="font-extrabold">{chunks}</b>,
                })}
            </span>
            <Tag>{e(`role.${me.user.role}`)}</Tag>
          </span>
        ) : waiting ? (
          <span aria-hidden className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{"\u00a0"}</span>
            <Tag className="invisible">{"\u00a0"}</Tag>
          </span>
        ) : (
          lead
        )
      }
      actions={
        me ? (
          <AccountAvatar user={me.user} className="size-14 text-headline sm:size-16" />
        ) : waiting ? (
          <span aria-hidden className="block size-14 sm:size-16" />
        ) : (
          action
        )
      }
    />
  );
}

export function AccountLoading({ label }: { label: string }) {
  return (
    <div aria-busy className="flex flex-col gap-4">
      <p className="sr-only" role="status">
        {label}
      </p>
      <div className="h-11 w-full max-w-md rounded-ctl bg-panel" />
      <div className="h-40 w-full max-w-[44rem] rounded-ctl bg-panel" />
    </div>
  );
}
