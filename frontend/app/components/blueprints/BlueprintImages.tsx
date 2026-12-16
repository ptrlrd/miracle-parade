"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { BlueprintImage } from "@/lib/blueprints";
import { cn } from "@/lib/cn";

export function BlueprintImages({ images, title }: { images: BlueprintImage[]; title: string }) {
  const t = useTranslations("blueprints");
  const ts = useTranslations("blueprintSocial");
  const [at, setAt] = useState(0);
  const shown = images[Math.min(at, images.length - 1)];
  if (!shown) return null;
  return (
    <div className="flex flex-col gap-2">
      <a href={shown.large} target="_blank" rel="noopener" className="block rounded-ctl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={shown.large}
          alt={t("pictureOf", { title })}
          width={1600}
          height={1000}
          decoding="async"
          fetchPriority={at === 0 ? "high" : "auto"}
          className="w-full rounded-ctl border-4 border-snow bg-panel-edge object-contain"
        />
      </a>
      {images.length > 1 && (
        <ul aria-label={ts("pictures")} className="flex gap-2 overflow-x-auto pb-1">
          {images.map((image, index) => (
            <li key={image.small} className="flex-none">
              <button
                type="button"
                aria-label={ts("pictureNumber", { number: index + 1, count: images.length })}
                aria-current={index === at}
                onClick={() => setAt(index)}
                className={cn(
                  "block overflow-hidden rounded-ctl border-[3px] border-snow",
                  index === at ? "outline-[3px] outline-offset-1 outline-action" : "opacity-75 hover:opacity-100",
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.small} alt="" loading="lazy" className="h-16 w-24 bg-panel-edge object-cover sm:h-20 sm:w-32" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
