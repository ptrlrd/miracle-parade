export const SITE_URL = "https://miracleparade.com";
export const PUBLIC_API_URL = "https://api.miracleparade.com";
export const ASSETS_URL = "https://cdn.miracleparade.com/icons";
export const SITE_ICON = `${ASSETS_URL}/site-icon.png`;
export const SHARE_IMAGE = `${ASSETS_URL}/share.jpg`;

const ICON_FILE = /^(.*\/icons)\/([^/]+)\.(?:webp|png)$/;

export function fullIcon(icon: string | undefined): string | null {
  const match = icon ? ICON_FILE.exec(icon) : null;
  return match ? `${match[1]}/full/${match[2]}.png` : null;
}

export const BUILDING = process.env.NEXT_PHASE === "phase-production-build";

export async function buildTimeSlugs<T extends string>(param: T): Promise<Record<T, string>[]> {
  return [{ [param]: "-" } as Record<T, string>];
}
