"use client";

import { createContext, useContext, type ReactNode, type Ref } from "react";
import { useTranslations } from "next-intl";
import { Tag } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import type { Reason } from "@/lib/hoyolab";
import { useLocalMoment } from "./local-moment";

export type HeadingRef = Ref<HTMLHeadingElement>;

export const ResetTime = createContext<string | null>(null);

export function StageHeading({ ref, children }: { ref: HeadingRef; children: ReactNode }) {
  return (
    <h2 ref={ref} tabIndex={-1} className="scroll-mt-24 text-headline outline-none">
      {children}
    </h2>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return <p className="max-w-measure rounded-ctl bg-note px-3.5 py-2.5 text-small font-bold">{children}</p>;
}

export function ReasonText({ id, reason, children }: { id?: string; reason: Reason; children?: ReactNode }) {
  const t = useTranslations("hoyolab.reason");
  const moment = useLocalMoment();
  const time = moment(useContext(ResetTime));
  return (
    <p id={id} role="alert" className="max-w-measure text-small font-bold text-danger">
      {t(reason, { time })} {children}
    </p>
  );
}

export function Check({
  checked,
  onChange,
  describedBy,
  required,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  describedBy?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5">
      <input
        type="checkbox"
        checked={checked}
        required={required}
        aria-describedby={describedBy}
        autoComplete="off"
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 size-5 flex-none accent-[var(--action)]"
      />
      <span className="min-w-0">{children}</span>
    </label>
  );
}

export function StatusTag({ stopped, children }: { stopped: boolean; children: ReactNode }) {
  return <Tag className={cn("whitespace-normal", stopped && "bg-tag-warning text-tag-warning-ink")}>{children}</Tag>;
}
