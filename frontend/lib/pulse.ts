import { ANALYTICS_KEY, parseChoice } from "@/lib/analytics-consent";

const ENDPOINT = "/api/editor/pulse";

interface PrivacySignals {
  globalPrivacyControl?: boolean;
  doNotTrack?: string | null;
}

export function countingAllowed(storedChoice: string | null, signals: PrivacySignals): boolean {
  if (parseChoice(storedChoice) === "no") return false;
  if (signals.globalPrivacyControl === true) return false;
  return signals.doNotTrack !== "1";
}

function allowedHere(): boolean {
  try {
    return countingAllowed(
      window.localStorage.getItem(ANALYTICS_KEY),
      navigator as Navigator & PrivacySignals,
    );
  } catch {
    return false;
  }
}

function send(body: Record<string, string | number | boolean>): void {
  if (!allowedHere()) return;
  void fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
    credentials: "omit",
  }).catch(() => {});
}

export function countView(path: string, lang: string): void {
  send({ kind: "view", path, lang });
}

export function countSearch(query: string, lang: string, results: number, clicked: boolean): void {
  send({ kind: "search", query, lang, results, clicked });
}
