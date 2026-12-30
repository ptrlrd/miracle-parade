import { editorApi } from "@/lib/editor-api";

export type PushStatus = "unsupported" | "off" | "on" | "blocked" | "unavailable";

function supported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const padded = key.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(key.length / 4) * 4, "=");
  const raw = window.atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index++) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

function encoded(buffer: ArrayBuffer | null): string {
  if (!buffer) return "";
  let text = "";
  for (const byte of new Uint8Array(buffer)) text += String.fromCharCode(byte);
  return window.btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function current(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function pushStatus(): Promise<PushStatus> {
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  try {
    const state = await editorApi.pushState();
    if (!state.available) return "unavailable";
    const subscription = await current();
    return subscription && state.endpoints.includes(subscription.endpoint) ? "on" : "off";
  } catch {
    return "unavailable";
  }
}

export async function enablePush(locale: string, resetHour: number): Promise<PushStatus> {
  if (!supported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "blocked" : "off";
  const state = await editorApi.pushState();
  if (!state.available) return "unavailable";
  const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(state.publicKey),
    }));
  await editorApi.pushSubscribe({
    endpoint: subscription.endpoint,
    p256dh: encoded(subscription.getKey("p256dh")),
    auth: encoded(subscription.getKey("auth")),
    locale,
    resetHour,
    topic: "reset",
  });
  return "on";
}

export async function disablePush(): Promise<PushStatus> {
  const subscription = await current();
  if (subscription) {
    const { subscribed } = await editorApi.pushUnsubscribe(subscription.endpoint, "reset");
    if (!subscribed) await subscription.unsubscribe();
  }
  return "off";
}
