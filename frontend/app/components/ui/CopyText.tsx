"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { buttonClasses } from "./Button";

const COPIED_MS = 2000;

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.className = "fixed opacity-0";
    document.body.appendChild(field);
    field.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    field.remove();
    return copied;
  }
}

export function CopyText({ text, label, className }: { text: string; label: string; className?: string }) {
  const t = useTranslations("friendBoard");
  const [copied, setCopied] = useState(false);

  async function copy() {
    const done = await copyText(text);
    setCopied(done);
    if (done) window.setTimeout(() => setCopied(false), COPIED_MS);
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={label}
      className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "min-h-11 max-w-full sm:min-h-[31px]", className)}
    >
      {copied ? (
        <Check aria-hidden className="size-4 flex-none" strokeWidth={3} />
      ) : (
        <Copy aria-hidden className="size-4 flex-none" strokeWidth={2.6} />
      )}
      <span className="min-w-0 truncate tracking-wide tabular-nums">{text}</span>
      <span role="status" className={copied ? "text-fine" : "sr-only"}>
        {copied ? t("copied") : ""}
      </span>
    </button>
  );
}
