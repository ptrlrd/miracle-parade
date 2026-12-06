export const SITE_URL = "https://miracleparade.com";
export const PUBLIC_API_URL = "https://api.miracleparade.com";

export const BUILDING = process.env.NEXT_PHASE === "phase-production-build";

export async function buildTimeSlugs<T extends string>(param: T): Promise<Record<T, string>[]> {
  return [{ [param]: "-" } as Record<T, string>];
}
