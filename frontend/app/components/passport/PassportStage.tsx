"use client";

import { forwardRef, useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Check, ClipboardCopy, Download, Link2 } from "lucide-react";
import { CardThemePicker } from "@/app/components/tools/CardThemePicker";
import { Segmented, buttonClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import type { CardThemeId } from "@/lib/share-card/card-themes";
import { samplePassportPath } from "@/lib/share-card/sample";
import type { MarketCardFormat } from "@/lib/share-card/market";

export const STAGE_FRAME = "relative w-full overflow-hidden rounded-tile border border-line bg-panel";

export function StageSkeleton() {
  return <div aria-hidden className={cn(STAGE_FRAME, "aspect-[1200/630] max-w-[44rem] bg-raise")} />;
}

export function SampleFigure({ caption }: { caption: string }) {
  const t = useTranslations("passportPage");
  return (
    <figure className="min-w-0 max-w-[44rem]">
      <div className={cn(STAGE_FRAME, "aspect-[1200/630]")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={samplePassportPath("wide")}
          alt={t("sampleAlt")}
          width={1200}
          height={630}
          decoding="async"
          className="block size-full object-contain"
        />
      </div>
      <figcaption className="mt-1.5 text-fine text-muted">{caption}</figcaption>
    </figure>
  );
}

export const StagePicture = forwardRef<
  HTMLDivElement,
  { path: string; format: MarketCardFormat; alt: string; failed: string; busy?: boolean; children?: ReactNode }
>(function StagePicture({ path, format, alt, failed, busy = false, children }, ref) {
  const [brokenPath, setBrokenPath] = useState("");
  const broken = brokenPath === path;
  return (
    <div
      ref={ref}
      id="passport-card"
      tabIndex={-1}
      aria-label={alt}
      aria-busy={busy}
      className={cn(
        busy && "opacity-70",
        STAGE_FRAME,
        "scroll-mt-24 outline-offset-4 focus-visible:outline-[3px] focus-visible:outline-focus",
        format === "wide" ? "aspect-[1200/630] max-w-[44rem]" : "aspect-[1080/1350] max-w-[22rem] sm:max-w-[26rem]",
      )}
    >
      {broken ? (
        <p role="status" className="grid size-full place-items-center px-4 text-center text-small font-bold text-muted">
          {failed}
        </p>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={path} alt={alt} onError={() => setBrokenPath(path)} className="size-full object-contain" />
      )}
      {children}
    </div>
  );
});

function canCopyImage(): boolean {
  return typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function";
}

export function StageActions({
  path,
  name,
  format,
  onFormat,
  formatBusy,
  canFormat,
  theme,
  onTheme,
  uid,
  image,
  ready,
  withFigure = true,
  children,
}: {
  path: string;
  name: string;
  format: MarketCardFormat;
  onFormat: (next: MarketCardFormat) => void;
  formatBusy: boolean;
  canFormat: boolean;
  theme: CardThemeId;
  onTheme: (next: CardThemeId) => void;
  uid: { available: boolean; shown: boolean; onChange: (shown: boolean) => void; busy: boolean };
  image: { url: string; blob: Blob } | null;
  ready: boolean;
  withFigure?: boolean;
  children?: ReactNode;
}) {
  const t = useTranslations("marketBoard.card");
  const s = useTranslations("passportStage");
  const [done, setDone] = useState<"image" | "link" | null>(null);
  const [failed, setFailed] = useState<"image" | "link" | null>(null);
  const [canImage, setCanImage] = useState(false);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setCanImage(canCopyImage()));
    return () => window.cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setDone(null), 2400);
    return () => window.clearTimeout(timer);
  }, [done]);

  function copyImage() {
    const blob = image
      ? Promise.resolve(image.blob)
      : fetch(path).then((response) => {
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
    if (!navigator.clipboard?.writeText) {
      setFailed("link");
      return;
    }
    void navigator.clipboard.writeText(`${window.location.origin}${path}`).then(
      () => setDone("link"),
      () => setFailed("link"),
    );
  }

  const button = cn(buttonClasses({ variant: "secondary", size: "sm" }), "min-h-11!");
  const status = failed === "image" ? t("copyFailed") : failed === "link" ? t("linkFailed") : done === "image" ? t("copied") : done === "link" ? t("linkCopied") : "";
  return (
    <div role="region" aria-label={s("actions")} className="flex min-w-0 flex-col gap-2.5">
      <CardThemePicker shown={theme} onChange={onTheme} />
      {canFormat && (
      <Segmented
        legend={t("formatLegend")}
        name="stage-format"
        value={format}
        disabled={formatBusy}
        onChange={onFormat}
        options={[
          { value: "wide", label: t("wide") },
          { value: "tall", label: t("tall") },
        ]}
      />
      )}
      <div className="flex flex-wrap gap-2">
        {ready ? (
          <a href={image?.url ?? path} download={`planet-passport-${name.slice(0, 8)}${format === "tall" ? "-tall" : ""}.png`} className={button}>
            <Download aria-hidden className="size-4" strokeWidth={2.5} />
            {t("download")}
          </a>
        ) : (
          <button type="button" disabled aria-disabled className={cn(button, "opacity-60")}>
            <Download aria-hidden className="size-4" strokeWidth={2.5} />
            {t("download")}
          </button>
        )}
        {canImage && (
          <button type="button" onClick={copyImage} disabled={!ready} className={cn(button, !ready && "opacity-60")}>
            {done === "image" ? <Check aria-hidden className="size-4" strokeWidth={2.5} /> : <ClipboardCopy aria-hidden className="size-4" strokeWidth={2.5} />}
            {t("copy")}
          </button>
        )}
        <button type="button" onClick={copyLink} className={button}>
          {done === "link" ? <Check aria-hidden className="size-4" strokeWidth={2.5} /> : <Link2 aria-hidden className="size-4" strokeWidth={2.5} />}
          {t("copyLink")}
        </button>
      </div>
      <div className="grid">
        {withFigure && (
          <p
            className={cn("col-start-1 row-start-1 text-fine text-muted", (!image || !ready || status !== "") && "invisible")}
            aria-hidden={!image}
          >
            {s("linkNote")}
          </p>
        )}
        <p role="status" className={cn("col-start-1 row-start-1 text-fine font-bold", !withFigure && "min-h-5")}>
          {ready ? status : s("preparing")}
        </p>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-small font-bold">
        <input
          type="checkbox"
          checked={uid.shown}
          disabled={(!uid.available && !uid.shown) || uid.busy}
          onChange={(event) => uid.onChange(event.target.checked)}
          className="size-4 accent-[var(--action)]"
        />
        {t("showUid")}
      </label>
      <p className="-mt-1.5 text-fine text-muted">{uid.available ? s("uidNote") : t("uidMissing")}</p>
      {children}
    </div>
  );
}
