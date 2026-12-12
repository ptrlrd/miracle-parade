export const SITE_URL = "https://miracleparade.com";
export const PUBLIC_API_URL = "https://api.miracleparade.com";
export const TAG_MANAGER_IDS = ["GTM-NTJ8CT9V", "GTM-5LM26NBQ"] as const;
const tagManagerScript = (id: string) =>
  `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({"gtm.start":new Date().getTime(),event:"gtm.js"});var f=d.getElementsByTagName(s)[0],j=d.createElement(s);j.async=true;j.src="https://www.googletagmanager.com/gtm.js?id="+i;f.parentNode.insertBefore(j,f);})(window,document,"script","dataLayer","${id}")`;
export const TAG_MANAGER_SCRIPT =
  TAG_MANAGER_IDS.map(tagManagerScript).join(";\n");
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

export const BAR_COLOR = "#414d60";
export const KOFI_URL = "https://ko-fi.com/miracleparade";
export const SOCIAL_LINKS = [
  { network: "X", href: "https://x.com/miracleparadepp" },
  { network: "Instagram", href: "https://www.instagram.com/miracleparadepp/" },
  { network: "TikTok", href: "https://www.tiktok.com/@miracle.parade" },
  { network: "YouTube", href: "https://www.youtube.com/@MiracleParade-r2f" },
] as const;
export const SEASON_GUIDE: string | null = "season-of-snowfall";
export const TABLE_GUIDES: Record<string, string> = {
  "season-of-snowfall": "season-of-snowfall",
};
export const DISCORD_URL = "https://discord.gg/gEMDpw6hFD";
export const MOBAI_ICON_URL =
  "https://cdn.miracleparade.com/icons/1007Npc_Mobai_s.webp";
export const MOBAI_DASHBOARD_URL = "https://mobai.miracleparade.com";
export const MOBAI_INVITE_URL =
  "https://discord.com/oauth2/authorize?client_id=1579717567482962002&permissions=8&integration_type=0&scope=bot+applications.commands";
export const MODELS_URL = (
  process.env.NEXT_PUBLIC_MODELS_URL ?? "/models"
).replace(/\/+$/, "");
export const VOYAGE_ART_URL = (
  process.env.NEXT_PUBLIC_VOYAGE_ART_URL ?? `${ASSETS_URL}/voyage`
).replace(/\/+$/, "");
