import { useSyncExternalStore } from "react";

const DISMISSED_KEY = "mp-install";
const VISITS_KEY = "mp-visits";
const SESSION_KEY = "mp-session-pages";
const CHANGE_EVENT = "mp-install-change";
const VISITS_NEEDED = 2;
const PAGES_NEEDED = 3;
const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;
const DONE = "done";

export type InstallPlatform = "ios" | "iosOther" | "android";

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
}

let offered: InstallEvent | null = null;
let asked = false;

function read(storage: () => Storage, key: string): string | null {
  try {
    return storage().getItem(key);
  } catch {
    return null;
  }
}

function write(storage: () => Storage, key: string, value: string): void {
  try {
    storage().setItem(key, value);
  } catch {
  }
}

const local = () => window.localStorage;
const session = () => window.sessionStorage;

function platform(): InstallPlatform | null {
  const agent = window.navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(agent)) return /CriOS|FxiOS|EdgiOS/.test(agent) ? "iosOther" : "ios";
  if (/Android/.test(agent)) return "android";
  return null;
}

function installed(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

function dismissed(): boolean {
  const saved = read(local, DISMISSED_KEY);
  if (!saved) return false;
  if (saved === DONE) return true;
  const until = Number(saved);
  return Number.isFinite(until) && until > Date.now();
}

function snapshot(): InstallPlatform | null {
  if (installed()) return null;
  if (asked) return platform();
  if (dismissed()) return null;
  const visits = Number(read(local, VISITS_KEY) ?? "0");
  const pages = Number(read(session, SESSION_KEY) ?? "0");
  return visits >= VISITS_NEEDED || pages >= PAGES_NEEDED ? platform() : null;
}

export function recordPageView(): void {
  const pages = Number(read(session, SESSION_KEY) ?? "0");
  if (pages === 0) write(local, VISITS_KEY, String(Number(read(local, VISITS_KEY) ?? "0") + 1));
  write(session, SESSION_KEY, String(pages + 1));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function close(saved: string): void {
  asked = false;
  write(local, DISMISSED_KEY, saved);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function dismissInstall(): void {
  close(DONE);
}

export function snoozeInstall(): void {
  close(String(Date.now() + SNOOZE_MS));
}

export function askToInstall(): void {
  asked = true;
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function installable(): boolean {
  return !installed() && platform() !== null;
}

export function useInstallable(): boolean {
  return useSyncExternalStore(subscribe, installable, () => false);
}

export function canInstallDirectly(): boolean {
  return offered !== null;
}

export async function installDirectly(): Promise<void> {
  const event = offered;
  offered = null;
  await event?.prompt();
  dismissInstall();
}

function subscribe(onChange: () => void): () => void {
  const onOffer = (event: Event) => {
    event.preventDefault();
    offered = event as InstallEvent;
    onChange();
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("beforeinstallprompt", onOffer);
  window.addEventListener("appinstalled", dismissInstall);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("beforeinstallprompt", onOffer);
    window.removeEventListener("appinstalled", dismissInstall);
  };
}

export function useInstallPrompt(): InstallPlatform | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

export function useDirectInstall(): boolean {
  return useSyncExternalStore(subscribe, canInstallDirectly, () => false);
}
