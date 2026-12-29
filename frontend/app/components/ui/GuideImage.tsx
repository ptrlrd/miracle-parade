"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Maximize2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import Modal from "@/app/components/shell/Modal";
import { useRetriedPicture } from "./use-retried-picture";

function LoadedImage({ src, alt }: { src: string; alt: string }) {
  const t = useTranslations("common");
  const [open, setOpen] = useState(false);
  const picture = useRetriedPicture();
  if (!picture) return null;
  const { attempt, ref, onError } = picture;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="guide-image-button"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={attempt}
          ref={ref}
          src={src}
          alt={alt}
          onError={onError}
          decoding="async"
          fetchPriority="low"
          className="guide-image"
        />
        <span aria-hidden className="guide-image-hint">
          <Maximize2 className="size-4" strokeWidth={2.6} />
        </span>
        <span className="sr-only">{t("enlargePicture")}</span>
      </button>
      {open &&
        createPortal(
          <Modal onClose={() => setOpen(false)} label={alt || t("enlargedPicture")} scrim="bg-scrim/90">
            <div
              className="flex size-full overflow-auto overscroll-contain p-3"
              onClick={(event) => {
                if (event.target === event.currentTarget) setOpen(false);
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={alt} className="m-auto max-w-none" />
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t("closePicture")}
              className="guide-image-close"
            >
              <X aria-hidden className="size-5" strokeWidth={2.8} />
            </button>
          </Modal>,
          document.body,
        )}
    </>
  );
}

export function GuideImage({ src, alt }: { src: string; alt: string }) {
  return <LoadedImage key={src} src={src} alt={alt} />;
}
