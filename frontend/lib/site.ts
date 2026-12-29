export const SITE_URL = "https://miracleparade.com";
export const PUBLIC_API_URL = "https://api.miracleparade.com";
export const ANALYTICS_ID = "G-M30ZTWB4X3";
export const CDN_URL = (process.env.NEXT_PUBLIC_CDN_URL ?? "https://cdn.miracleparade.com").replace(
  /\/+$/,
  "",
);
export const ASSETS_URL = "https://cdn.miracleparade.com/icons";
export const SITE_ICON = `${ASSETS_URL}/site-logo.png`;
export const SITE_ICON_ON_DARK = `${ASSETS_URL}/site-logo-light-text.png`;
export const DOUGH_ICON = `${ASSETS_URL}/currency/dough.webp`;
export const SHARE_IMAGE = `${ASSETS_URL}/share.jpg`;

const ICON_FILE = /^(.*\/icons)\/([^/]+)\.(?:webp|png)$/;

export function fullIcon(icon: string | undefined): string | null {
  const match = icon ? ICON_FILE.exec(icon) : null;
  return match ? `${match[1]}/full/${match[2]}.png` : null;
}

export const BUILDING = process.env.NEXT_PHASE === "phase-production-build";

export async function buildTimeSlugs<T extends string>(
  param: T,
): Promise<Record<T, string>[]> {
  return [{ [param]: "-" } as Record<T, string>];
}

export const BAR_COLOR = "#171238";
export const KOFI_URL = "https://ko-fi.com/miracleparade";
export const SOCIAL_LINKS = [
  { network: "X", href: "https://x.com/miracle_parade" },
  { network: "Instagram", href: "https://www.instagram.com/miracle.parade/" },
  { network: "TikTok", href: "https://www.tiktok.com/@miracle.parade" },
  { network: "YouTube", href: "https://www.youtube.com/@MiracleParade-r2f" },
] as const;
export const SEASON_GUIDE: string | null = "season-of-snowfall";
export const DISCORD_URL = "https://discord.gg/gEMDpw6hFD";
export const MOBAI_ICON_URL =
  "https://cdn.miracleparade.com/icons/1007Npc_Mobai_s.webp";
export const MOBAI_DASHBOARD_URL = "https://mobai.miracleparade.com";
export const MOBAI_INVITE_URL =
  "https://discord.com/oauth2/authorize?client_id=1579717567482962002&permissions=8&integration_type=0&scope=bot+applications.commands";
export const MODELS_URL = (
  process.env.NEXT_PUBLIC_MODELS_URL ?? "/models"
).replace(/\/+$/, "");
export const STUDIO_BACKGROUNDS_URL = "/studio-backgrounds/1";
export const VOYAGE_ART_URL = (
  process.env.NEXT_PUBLIC_VOYAGE_ART_URL ?? `${ASSETS_URL}/voyage`
).replace(/\/+$/, "");
