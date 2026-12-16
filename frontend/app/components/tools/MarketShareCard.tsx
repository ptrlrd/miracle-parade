"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, ClipboardCopy, Download, Link2 } from "lucide-react";
import { buttonClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { marketCardPath } from "@/lib/share-card/market";

type Done = "image" | "link" | null;
type Failed = "image" | "link" | null;

function canCopyImage(): boolean {
  return typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function";
}

export function MarketShareCard({ listingId, stamp }: { listingId: string; stamp: string }) {
  const t = useTranslations("marketBoard.card");
  const path = `${marketCardPath(listingId)}?t=${encodeURIComponent(stamp)}`;
  const [done, setDone] = useState<Done>(null);
  const [failed, setFailed] = useState<Failed>(null);
  const [broken, setBroken] = useState(false);
  const [abilities, setAbilities] = useState({ image: false });

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setAbilities({ image: canCopyImage() }));
    return () => window.cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setDone(null), 2400);
    return () => window.clearTimeout(timer);
  }, [done]);

  function copyImage() {
    const blob = fetch(path).then((response) => {
      if (!response.ok) throw new Error("card");
      return response.blob();
    });
    setFailed(null);
    void navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]).then(
      () => setDone("image"),
      () => setFailed("image"),
    );
  }

  function copyLink() {
    setFailed(null);
    const url = `${window.location.origin}${path}`;
    if (!navigator.clipboard?.writeText) {
      setFailed("link");
      return;
    }
    void navigator.clipboard.writeText(url).then(
      () => setDone("link"),
      () => setFailed("link"),
    );
  }

  const status = done === "image" ? t("copied") : done === "link" ? t("linkCopied") : "";
  const problem = failed === "image" ? t("copyFailed") : failed === "link" ? t("linkFailed") : "";
  const button = cn(buttonClasses({ variant: "secondary", size: "sm" }), "min-h-11");

  return (
    <div className="flex flex-col gap-2">
      <p className="text-small font-bold">{t("title")}</p>
      <p className="text-fine text-muted">{t("lead")}</p>
      <div className="relative aspect-[1200/630] w-full max-w-[34rem] overflow-hidden rounded-tile border-[3px] border-paper bg-panel">
        {broken ? (
          <p role="status" className="grid size-full place-items-center px-4 text-center text-small font-bold text-muted">
            {t("failed")}
          </p>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={path}
            alt={t("alt")}
            loading="lazy"
            onError={() => setBroken(true)}
            className="size-full object-contain"
          />
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {abilities.image && (
          <button type="button" onClick={copyImage} className={button}>
            {done === "image" ? (
              <Check aria-hidden className="size-4" strokeWidth={2.5} />
            ) : (
              <ClipboardCopy aria-hidden className="size-4" strokeWidth={2.5} />
            )}
            {t("copy")}
          </button>
        )}
        <a href={path} download={`planet-passport-${listingId.slice(0, 8)}.png`} className={button}>
          <Download aria-hidden className="size-4" strokeWidth={2.5} />
          {t("download")}
        </a>
        <button type="button" onClick={copyLink} className={button}>
          {done === "link" ? (
            <Check aria-hidden className="size-4" strokeWidth={2.5} />
          ) : (
            <Link2 aria-hidden className="size-4" strokeWidth={2.5} />
          )}
          {t("copyLink")}
        </button>
      </div>
      <p role="status" className="min-h-5 text-fine font-bold">
        {problem || status}
      </p>
    </div>
  );
}
