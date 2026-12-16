"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { PassportPhoto } from "@/app/components/tools/PassportPhoto";
import { Link } from "@/i18n/navigation";
import { editorApi, type OwnMarketListing } from "@/lib/editor-api";
import { BACKDROP_CSS, PHOTO_RATIO } from "@/lib/passport-photo";
import { marketCardPath } from "@/lib/share-card/market";

export function PassportPanel() {
  const t = useTranslations("marketBoard.card.passport");
  const uid = useId();
  const [photo, setPhoto] = useState<string | null>(null);
  const [listing, setListing] = useState<OwnMarketListing | null>(null);

  useEffect(() => {
    let current = true;
    editorApi
      .passportPhoto()
      .then((result) => current && setPhoto(result.photo))
      .catch(() => current && setPhoto(""));
    editorApi
      .myMarketListing("")
      .then((mine) => current && setListing(mine.listing))
      .catch(() => current && setListing(null));
    return () => {
      current = false;
    };
  }, []);

  const version = photo ? `-${encodeURIComponent(photo.split("/").pop() ?? "")}` : "";
  return (
    <section aria-labelledby={`${uid}-title`} className="mt-8 flex flex-col gap-3 border-t-4 border-dotted border-line pt-7">
      <div>
        <h2 id={`${uid}-title`}>{t("title")}</h2>
        <p className="mt-1 max-w-measure text-small text-muted">{t("lead")}</p>
      </div>
      {photo !== null && (
        <div className="flex flex-col gap-4 md:flex-row md:items-start">
          <div className="max-w-md">
            <PassportPhoto photo={photo} onChange={setPhoto} lead={false} />
          </div>
          <div className="flex min-w-0 max-w-[34rem] flex-1 flex-col gap-2">
            <p className="text-small font-bold">{t("preview")}</p>
            {listing && !listing.hidden ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`${marketCardPath(listing.id)}?t=${encodeURIComponent(listing.savedAt)}${version}`}
                alt=""
                loading="lazy"
                className="aspect-[1200/630] w-full rounded-tile border-[3px] border-paper bg-panel object-contain"
              />
            ) : (
              <div className="flex flex-col items-start gap-2">
                <div
                  style={{ backgroundImage: BACKDROP_CSS, aspectRatio: `${PHOTO_RATIO.width} / ${PHOTO_RATIO.height}` }}
                  className="grid w-40 place-items-center overflow-hidden rounded-tile border-[3px] border-paper"
                >
                  {photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photo} alt="" className="size-full object-cover" />
                  ) : (
                    <span aria-hidden className="size-6 rounded-full bg-paper/40" />
                  )}
                </div>
                <p className="text-fine text-muted">{photo ? t("previewNote") : t("previewNeighbor")}</p>
                <Link href="/market" className="link text-small font-bold">
                  {t("market")}
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
