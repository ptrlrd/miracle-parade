import { DOUGH_ICON } from "@/lib/site";

export const CARD_PICTURE_HOSTS = ["cdn.miracleparade.com", "miracleparade.com", "uploads.miracleparade.com"] as const;

export const DOUGH_CARD_ICON = DOUGH_ICON.replace(/\.webp$/, ".png");

export function isTrustedPictureUrl(url: string): boolean {
  return CARD_PICTURE_HOSTS.some((host) => url.startsWith(`https://${host}/`));
}
