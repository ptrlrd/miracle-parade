"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Check, ClipboardCopy, Download, Link2, Share2 } from "lucide-react";
import { StudioDialog } from "@/app/components/studio/StudioDialog";
import { buttonClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { fileSlug } from "@/lib/share-text";
import { drawLevelCard, type LevelCardInput } from "./level-card";

type Done = "image" | "link" | null;
type Failed = "image" | "link" | "apps" | null;

export interface ShareLevelProps {
  card: LevelCardInput;
  anchor: string;
  labels: { button: string; title: string; alt: string; post: string };
}

export function ShareLevel({ card, anchor, labels }: ShareLevelProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "min-h-11 bg-paper sm:min-h-10")}
      >
        <Share2 aria-hidden className="size-4" strokeWidth={2.5} />
        {labels.button}
      </button>
      {open && <LevelDialog card={card} anchor={anchor} labels={labels} onClose={() => setOpen(false)} />}
    </>
  );
}

function canCopyImage(): boolean {
  return typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function";
}

function canShareApps(): boolean {
  return typeof navigator.share === "function";
}

function LevelDialog({ card, anchor, labels, onClose }: ShareLevelProps & { onClose: () => void }) {
  const t = useTranslations("studio");
  const [picture, setPicture] = useState<{ blob: Blob; src: string } | null>(null);
  const [done, setDone] = useState<Done>(null);
  const [failed, setFailed] = useState<Failed>(null);
  const [abilities] = useState(() => ({ image: canCopyImage(), apps: canShareApps() }));
  const [url] = useState(() => `${window.location.origin}${window.location.pathname}#${anchor}`);

  useEffect(() => {
    let current = true;
    let made: string | null = null;
    void drawLevelCard(card)
      .then((blob) => {
        if (!current) return;
        made = URL.createObjectURL(blob);
        setPicture({ blob, src: made });
      })
      .catch(() => null);
    return () => {
      current = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [card]);

  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setDone(null), 2400);
    return () => window.clearTimeout(timer);
  }, [done]);

  const succeed = (kind: Done) => {
    setFailed(null);
    setDone(kind);
  };
  const fail = (kind: Failed) => {
    setDone(null);
    setFailed(kind);
  };
  const fileName = `${fileSlug(labels.title, "chef-level")}.png`;
  const copyImage = () => {
    if (!picture) return;
    void navigator.clipboard.write([new ClipboardItem({ "image/png": picture.blob })]).then(
      () => succeed("image"),
      () => fail("image"),
    );
  };
  const copyLink = () => {
    if (!navigator.clipboard?.writeText) {
      fail("link");
      return;
    }
    void navigator.clipboard.writeText(url).then(
      () => succeed("link"),
      () => fail("link"),
    );
  };
  const shareApps = () => {
    const file = picture ? new File([picture.blob], fileName, { type: "image/png" }) : null;
    const withFile = file && navigator.canShare?.({ files: [file] });
    const text = labels.post;
    setFailed(null);
    void navigator.share(withFile ? { files: [file], text, url } : { text, url }).catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      fail("apps");
    });
  };

  const status =
    done === "image" ? `${t("share.imageCopied")} ${t("share.pasteTip")}` : done === "link" ? t("copied") : "";
  const problem =
    failed === "image"
      ? t("share.imageFailed")
      : failed === "link"
        ? t("share.linkFailed")
        : failed === "apps"
          ? t("share.appsFailed")
          : "";

  return (
    <StudioDialog title={labels.title} onClose={onClose} wide>
      <div className="mx-auto max-h-[52dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-tile border-[3px] border-paper bg-panel">
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={picture.src} alt={labels.alt} className="block h-auto w-full" />
        ) : (
          <p role="status" className="grid aspect-[4/5] place-items-center px-4 text-center text-small font-bold text-muted">
            {t("share.making")}
          </p>
        )}
      </div>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {abilities.image && (
          <DialogButton disabled={!picture} onClick={copyImage} icon={done === "image" ? Check : ClipboardCopy}>
            {t("share.copyImage")}
          </DialogButton>
        )}
        {picture ? (
          <a
            href={picture.src}
            download={fileName}
            className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "min-h-11")}
          >
            <Download aria-hidden className="size-4" strokeWidth={2.5} />
            {t("share.download")}
          </a>
        ) : (
          <DialogButton disabled icon={Download}>
            {t("share.download")}
          </DialogButton>
        )}
        {abilities.apps && (
          <DialogButton onClick={shareApps} icon={Share2}>
            {t("share.apps")}
          </DialogButton>
        )}
        <DialogButton onClick={copyLink} icon={done === "link" ? Check : Link2}>
          {t("share.copyLink")}
        </DialogButton>
      </div>
      <p role="status" className="mt-2 min-h-5 text-center text-fine font-bold text-ink">
        {status}
      </p>
      <p role="alert" className={cn("text-center text-fine font-bold text-danger", !problem && "sr-only")}>
        {problem}
      </p>
    </StudioDialog>
  );
}

function DialogButton({
  children,
  onClick,
  disabled,
  icon: Icon,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  icon: typeof Check;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "min-h-11")}
    >
      <Icon aria-hidden className="size-4" strokeWidth={2.5} />
      {children}
    </button>
  );
}
