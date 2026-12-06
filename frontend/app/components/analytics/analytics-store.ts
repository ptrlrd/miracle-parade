import { useSyncExternalStore } from "react";
import {
  ANALYTICS_KEY,
  parseChoice,
  shouldAskConsent,
  shouldLoadAnalytics,
  type AnalyticsChoice,
} from "@/lib/analytics-consent";

const CHANGE_EVENT = "mp-analytics-change";

export interface AnalyticsState {
  choice: AnalyticsChoice | null;
  ask: boolean;
  load: boolean;
}

let unsavedChoice: AnalyticsChoice | null = null;

function readChoice(): AnalyticsChoice | null {
  try {
    return parseChoice(window.localStorage.getItem(ANALYTICS_KEY)) ?? unsavedChoice;
  } catch {
    return unsavedChoice;
  }
}

function readZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    return null;
  }
}

export function setAnalyticsChoice(choice: AnalyticsChoice): void {
  try {
    window.localStorage.setItem(ANALYTICS_KEY, choice);
    unsavedChoice = null;
  } catch {
    unsavedChoice = choice;
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function snapshot(): string {
  const choice = readChoice();
  const zone = readZone();
  return [choice ?? "", shouldAskConsent(choice, zone) ? "ask" : "", shouldLoadAnalytics(choice, zone) ? "load" : ""].join(":");
}

const serverNull = () => null;

export function useAnalyticsState(): AnalyticsState | null {
  const state = useSyncExternalStore(subscribe, snapshot, serverNull);
  if (state === null) return null;
  const [choice, ask, load] = state.split(":");
  return { choice: parseChoice(choice), ask: ask === "ask", load: load === "load" };
}

export function useConsentPending(): boolean {
  return useAnalyticsState()?.ask ?? false;
}
