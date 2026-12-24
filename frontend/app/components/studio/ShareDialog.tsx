"use client";

import { useEffect, useId, useMemo, useState, type ReactNode, type RefObject } from "react";
import { Check, ClipboardCopy, Download, Link2, MessageSquareText, Share2 } from "lucide-react";
import { buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { OUTFIT_SHARE_PATH, lookCodeFrom } from "@/lib/blueprints";
import { cn } from "@/lib/cn";
import { fileSlug, shareLinks, type ShareChannel } from "@/lib/share-text";
import { offerShareCard } from "@/lib/studio-share";
import { drawShareCard, type CardPiece } from "./share-card";
import { StudioDialog } from "./StudioDialog";
import { useStudioNames } from "./studio-context";

const WORDMARK = "miracleparade.com";

type Done = "image" | "text" | "link" | null;
type Failed = "image" | "text" | "link" | "apps" | null;

function canCopyImage(): boolean {
  return typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function";
}

function canShareApps(): boolean {
  return typeof navigator.share === "function";
}

export function ShareDialog({
  title,
  url,
  pieces,
  snapshot,
  backdrop,
  minicorner = true,
  neighborName = null,
  onClose,
}: {
  title: string;
  url: string;
  pieces: CardPiece[];
  snapshot: () => string | null;
  backdrop: RefObject<HTMLElement | null>;
  minicorner?: boolean;
  neighborName?: string | null;
  onClose: () => void;
}) {
  const { t } = useStudioNames();
  const id = useId();
  const count = pieces.length;
  const lookCode = minicorner ? lookCodeFrom(url) : null;
  const [post, setPost] = useState(() =>
    neighborName === null
      ? t("share.post", { name: title, count, url })
      : count > 0
        ? t("dress.sharePostCount", { name: neighborName, count, url })
        : t("dress.sharePost", { name: neighborName, url }),
  );
  const [card, setCard] = useState<{ blob: Blob; src: string } | null>(null);
  const [done, setDone] = useState<Done>(null);
  const [failed, setFailed] = useState<Failed>(null);
  const [abilities] = useState(() => ({ image: canCopyImage(), apps: canShareApps() }));
  const links = useMemo(
    () => shareLinks({
        url,
        text: post,
        title: neighborName === null ? t("share.redditTitle", { name: title }) : t("dress.shareReddit", { name: neighborName }),
      }),
    [url, post, title, neighborName, t],
  );

  useEffect(() => {
    let current = true;
    let made: string | null = null;
    const picture = snapshot();
    void drawShareCard({
      snapshot: picture,
      title,
      countLabel: neighborName !== null && count === 0 ? "" : t("share.cardPieces", { count }),
      pieces,
      wordmark: WORDMARK,
      backdrop: backdrop.current,
    })
      .then((blob) => {
        if (!current) return;
        made = URL.createObjectURL(blob);
        setCard({ blob, src: made });
        void offerShareCard(url, blob);
      })
      .catch(() => null);
    return () => {
      current = false;
      if (made) URL.revokeObjectURL(made);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
  const copyText = (text: string, kind: "text" | "link") => {
    if (!navigator.clipboard?.writeText) {
      fail(kind);
      return;
    }
    void navigator.clipboard.writeText(text).then(
      () => succeed(kind),
      () => fail(kind),
    );
  };
  const fileName = `${fileSlug(title)}.png`;
  const copyImage = () => {
    if (!card) return;
    void navigator.clipboard.write([new ClipboardItem({ "image/png": card.blob })]).then(
      () => succeed("image"),
      () => fail("image"),
    );
  };
  const shareApps = () => {
    const file = card ? new File([card.blob], fileName, { type: "image/png" }) : null;
    const withFile = file && navigator.canShare?.({ files: [file] });
    setFailed(null);
    void navigator.share(withFile ? { files: [file], text: post, url } : { text: post, url }).catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      fail("apps");
    });
  };

  const channels: { id: ShareChannel; label: string }[] = [
    { id: "x", label: t("share.x") },
    { id: "facebook", label: t("share.facebook") },
    { id: "reddit", label: t("share.reddit") },
    { id: "bluesky", label: t("share.bluesky") },
  ];
  const status =
    done === "image" ? `${t("share.imageCopied")} ${t("share.pasteTip")}` : done === "text" ? t("share.textCopied") : done === "link" ? t("copied") : "";
  const problem =
    failed === "image"
      ? t("share.imageFailed")
      : failed === "text"
        ? t("share.textFailed")
        : failed === "link"
          ? t("share.linkFailed")
          : failed === "apps"
            ? t("share.appsFailed")
            : "";

  return (
    <StudioDialog title={t("share.title")} onClose={onClose} wide>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-5">
        <div className="min-w-0">
          <div className="relative aspect-[1200/630] w-full overflow-hidden rounded-tile border border-line bg-panel">
            {card ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={card.src} alt={t("share.cardAlt", { name: title })} className="size-full object-contain" />
            ) : (
              <p role="status" className="grid size-full place-items-center px-4 text-center text-small font-bold text-muted">
                {t("share.making")}
              </p>
            )}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {abilities.image && (
              <ShareButton disabled={!card} onClick={copyImage} icon={done === "image" ? Check : ClipboardCopy}>
                {t("share.copyImage")}
              </ShareButton>
            )}
            {card ? (
              <a href={card.src} download={fileName} className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "min-h-11")}>
                <Download aria-hidden className="size-4" strokeWidth={2.5} />
                {t("share.download")}
              </a>
            ) : (
              <ShareButton disabled icon={Download}>
                {t("share.download")}
              </ShareButton>
            )}
            {abilities.apps && (
              <ShareButton onClick={shareApps} icon={Share2}>
                {t("share.apps")}
              </ShareButton>
            )}
          </div>
          <p className="mt-3 text-fine text-muted">{neighborName === null ? t("share.includesCharacter") : t("dress.shareIncludes", { name: neighborName })}</p>
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <div>
            <label htmlFor={`${id}post`} className="mb-1.5 block text-small font-extrabold">
              {t("share.postLabel")}
            </label>
            <textarea
              id={`${id}post`}
              value={post}
              rows={5}
              onChange={(event) => setPost(event.target.value)}
              className="block w-full resize-y rounded-ctl border border-line-strong bg-paper px-3.5 py-2.5 text-small text-ink transition-colors duration-150 hover:border-line-strong"
            />
          </div>
          <div>
            <p className="mb-1.5 text-small font-extrabold">{t("share.postTo")}</p>
            <div className="flex flex-wrap gap-2">
              {channels.map((channel) => (
                <a
                  key={channel.id}
                  href={links[channel.id]}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "min-h-11")}
                >
                  {channel.label}
                </a>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <ShareButton onClick={() => copyText(post, "text")} icon={done === "text" ? Check : MessageSquareText}>
              {t("share.discord")}
            </ShareButton>
            <ShareButton onClick={() => copyText(url, "link")} icon={done === "link" ? Check : Link2}>
              {t("share.copyLink")}
            </ShareButton>
            {lookCode && (
              <Link
                href={`${OUTFIT_SHARE_PATH}?look=${lookCode}`}
                rel="nofollow"
                prefetch={false}
                className={cn(buttonClasses({ size: "sm" }), "min-h-11")}
              >
                {t("share.minicorner")}
              </Link>
            )}
          </div>
          <p role="status" className="min-h-5 text-fine font-bold text-ink">
            {status}
          </p>
          <p role="alert" className={cn("text-fine font-bold text-danger", !problem && "sr-only")}>
            {problem}
          </p>
        </div>
      </div>
    </StudioDialog>
  );
}

function ShareButton({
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
