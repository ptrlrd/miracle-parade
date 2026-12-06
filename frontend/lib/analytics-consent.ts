export const ANALYTICS_KEY = "mp-analytics";
export const ANALYTICS_CHOICES = ["yes", "no"] as const;
export type AnalyticsChoice = (typeof ANALYTICS_CHOICES)[number];

const CONSENT_ZONES = new Set([
  "Atlantic/Reykjavik",
  "Atlantic/Canary",
  "Atlantic/Madeira",
  "Atlantic/Azores",
  "Atlantic/Faroe",
  "Atlantic/Faeroe",
  "Atlantic/Jan_Mayen",
  "Arctic/Longyearbyen",
  "Asia/Nicosia",
  "Asia/Famagusta",
  "Africa/Ceuta",
  "America/Guadeloupe",
  "America/Martinique",
  "America/Cayenne",
  "America/Marigot",
  "Indian/Reunion",
  "Indian/Mayotte",
]);

export function parseChoice(raw: unknown): AnalyticsChoice | null {
  return raw === "yes" || raw === "no" ? raw : null;
}

export function needsConsent(zone: string | null | undefined): boolean {
  if (typeof zone !== "string" || zone.trim() === "") return true;
  const known = zone.trim();
  if (!known.includes("/") || known.startsWith("Etc/")) return true;
  return known.startsWith("Europe/") || CONSENT_ZONES.has(known);
}

export function shouldLoadAnalytics(
  choice: AnalyticsChoice | null,
  zone: string | null | undefined,
): boolean {
  if (choice !== null) return choice === "yes";
  return !needsConsent(zone);
}

export function shouldAskConsent(
  choice: AnalyticsChoice | null,
  zone: string | null | undefined,
): boolean {
  return choice === null && needsConsent(zone);
}
