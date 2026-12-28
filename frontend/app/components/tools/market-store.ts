"use client";

import { useMemo, useSyncExternalStore } from "react";
import { parseMarketMemory, type MarketMemory } from "@/lib/market-board";
import { MARKET_CHANGE_EVENT, MARKET_MEMORY_KEY } from "./market-identity";

const HOME_CARD_KEY = "mp-home-card";
const REPORTED_KEY = "mp-market-reported";
const DEVICE_KEY_LOCK = "mp-device-key";
const REPORTED_MAX = 200;
const MINUTE_MS = 60_000;

export const HOME_CARDS = ["market", "today"] as const;
export type HomeCard = (typeof HOME_CARDS)[number];

const memory = new Map<string, string>();

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

function write(key: string, value: string): void {
  memory.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
  }
  window.dispatchEvent(new Event(MARKET_CHANGE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(MARKET_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(MARKET_CHANGE_EVENT, onChange);
  };
}

const serverNull = () => null;

export function useMarketMemory(): MarketMemory | null {
  const raw = useSyncExternalStore(subscribe, () => read(MARKET_MEMORY_KEY) ?? "", serverNull);
  return useMemo(() => (raw === null ? null : parseMarketMemory(raw)), [raw]);
}

export function saveMarketMemory(next: MarketMemory): void {
  write(MARKET_MEMORY_KEY, JSON.stringify(next));
}

export function readMarketMemory(): MarketMemory {
  return parseMarketMemory(read(MARKET_MEMORY_KEY));
}

export function readMarketToken(): string {
  return readMarketMemory().token;
}

export function rememberMarketToken(token: string): void {
  saveMarketMemory({ ...parseMarketMemory(read(MARKET_MEMORY_KEY)), token });
}

async function firstDeviceKey(issue: () => Promise<string>): Promise<string> {
  const known = readMarketToken();
  if (known) return known;
  const issued = await issue();
  const kept = readMarketToken() || issued;
  if (kept === issued) rememberMarketToken(issued);
  return kept;
}

export async function sharedDeviceKey(issue: () => Promise<string>): Promise<string> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  return locks ? await locks.request(DEVICE_KEY_LOCK, () => firstDeviceKey(issue)) : firstDeviceKey(issue);
}

export function useHomeCard(): HomeCard {
  const saved = useSyncExternalStore(subscribe, () => read(HOME_CARD_KEY), serverNull);
  return saved === "today" ? "today" : "market";
}

export function saveHomeCard(card: HomeCard): void {
  write(HOME_CARD_KEY, card);
}

function subscribeMinute(onChange: () => void): () => void {
  const timer = window.setInterval(onChange, MINUTE_MS / 2);
  return () => window.clearInterval(timer);
}

const currentMinute = () => Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;

export function useMinuteClock(): number | null {
  return useSyncExternalStore(subscribeMinute, currentMinute, serverNull);
}

function parseReported(raw: string | null): string[] {
  try {
    const data: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(data) ? data.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function useReported(): ReadonlySet<string> {
  const raw = useSyncExternalStore(subscribe, () => read(REPORTED_KEY) ?? "", serverNull);
  return useMemo(() => new Set(parseReported(raw)), [raw]);
}

export function markReported(listingId: string): void {
  const known = parseReported(read(REPORTED_KEY)).filter((id) => id !== listingId);
  write(REPORTED_KEY, JSON.stringify([listingId, ...known].slice(0, REPORTED_MAX)));
}
