import { SITE_URL } from "@/lib/site";

const PRODUCTION_HOSTNAME = new URL(SITE_URL).hostname;

export function isProductionHost(hostname: string): boolean {
  return hostname === PRODUCTION_HOSTNAME;
}
