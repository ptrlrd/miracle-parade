export const ADMIN_TABS = [
  "admin",
  "market",
  "trixie-log",
  "mobai-log",
  "code-reports",
  "uninstall",
] as const;

export type AdminTab = (typeof ADMIN_TABS)[number];

export function adminTabFor(hash: string): AdminTab {
  return (ADMIN_TABS as readonly string[]).includes(hash) ? (hash as AdminTab) : "admin";
}
