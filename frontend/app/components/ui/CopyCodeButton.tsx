"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonClasses } from "./Button";

const COPIED_MS = 2000;

export function CopyCodeButton({ text }: { text: string }) {
  const t = useTranslations("common");
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button type="button" onClick={copy} className={buttonClasses({ variant: "secondary", size: "sm" })}>
      {copied ? (
        <Check aria-hidden className="size-4" strokeWidth={3} />
      ) : (
        <Copy aria-hidden className="size-4" strokeWidth={2.6} />
      )}
      <span role="status">{copied ? t("codeCopied") : t("copyCode")}</span>
    </button>
  );
}
