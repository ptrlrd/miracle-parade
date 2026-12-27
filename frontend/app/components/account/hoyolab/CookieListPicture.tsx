import { useTranslations } from "next-intl";

export interface LabeledPicture {
  src: string;
  width: number;
  height: number;
}

export const COOKIE_LIST_PICTURE: LabeledPicture | null = null;

export function CookieListPicture({ picture }: { picture: LabeledPicture | null }) {
  const t = useTranslations("hoyolab.cookies");
  if (!picture) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={picture.src}
      width={picture.width}
      height={picture.height}
      alt={t("pictureAlt")}
      loading="lazy"
      className="h-auto w-full rounded-callout border border-rule"
    />
  );
}
