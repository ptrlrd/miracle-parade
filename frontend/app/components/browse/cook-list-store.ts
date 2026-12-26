import { useSyncExternalStore } from "react";
import { MAX_PICKS, clampServings, type CookPick, type CookPicks } from "@/lib/cook-list";

export const COOK_STORAGE_KEY = "mp-cook-list";
export const COOK_EVENT = "mp-cook-list-change";

const MAX_NAME = 80;
const MAX_KEY = 40;
const RECIPE_KEY = /^(?:\d+|[a-z0-9]+(?:-[a-z0-9]+)+)$/;
const HIDDEN_CHARACTERS = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;

export type CookUndoKind = "clear" | "remove" | "add";

export interface CookUndo {
  kind: CookUndoKind;
  count: number;
  name?: string;
  already?: number;
  before: CookPicks;
}

export interface CookSnapshot {
  picks: CookPicks;
  saving: boolean;
  undo: CookUndo | null;
}

export const EMPTY_COOK: CookSnapshot = { picks: {}, saving: true, undo: null };

function isRecipeKey(key: string): boolean {
  return key.length <= MAX_KEY && RECIPE_KEY.test(key);
}

function cleanName(name: string): string {
  return name.replace(HIDDEN_CHARACTERS, "").slice(0, MAX_NAME);
}

export function parseCookPicks(raw: string | null): CookPicks {
  if (!raw) return {};
  try {
    const data = JSON.parse(raw) as unknown;
    if (!data || typeof data !== "object" || Array.isArray(data)) return {};
    const picks: Record<string, CookPick> = {};
    for (const [key, value] of Object.entries(data).slice(0, MAX_PICKS)) {
      if (!isRecipeKey(key) || !value || typeof value !== "object") continue;
      const { servings, name } = value as { servings?: unknown; name?: unknown };
      picks[key] = {
        servings: clampServings(servings),
        name: typeof name === "string" ? cleanName(name) : "",
      };
    }
    return picks;
  } catch {
    return {};
  }
}

let snapshot: CookSnapshot = EMPTY_COOK;
let lastRaw: string | null | undefined;
let memoryOnly = false;
let loaded = false;

export function syncCookList(): void {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(COOK_STORAGE_KEY);
  } catch {
    if (snapshot.saving) snapshot = { ...snapshot, saving: false };
    memoryOnly = true;
    return;
  }
  if (!memoryOnly && raw !== lastRaw) {
    lastRaw = raw;
    snapshot = { picks: parseCookPicks(raw), saving: true, undo: null };
  }
}

export function readCookList(): CookSnapshot {
  if (!loaded) {
    loaded = true;
    syncCookList();
  }
  return snapshot;
}

function commit(picks: CookPicks, undo: CookUndo | null): void {
  const raw = JSON.stringify(picks);
  try {
    window.localStorage.setItem(COOK_STORAGE_KEY, raw);
    lastRaw = raw;
    memoryOnly = false;
  } catch {
    memoryOnly = true;
  }
  snapshot = { picks, saving: !memoryOnly, undo };
  window.dispatchEvent(new Event(COOK_EVENT));
}

export type AddResult = "added" | "full" | "unchanged";

export function addPick(key: string, name: string, servings = 1): AddResult {
  const { picks } = readCookList();
  if (!isRecipeKey(key) || Object.hasOwn(picks, key)) return "unchanged";
  if (Object.keys(picks).length >= MAX_PICKS) return "full";
  commit({ ...picks, [key]: { servings: clampServings(servings), name: cleanName(name) } }, null);
  return "added";
}

export function removePick(key: string): void {
  const { picks } = readCookList();
  if (!Object.hasOwn(picks, key)) return;
  const next = { ...picks };
  const name = next[key].name;
  delete next[key];
  commit(next, { kind: "remove", count: 1, name, before: picks });
}

export interface AddedPicks {
  added: number;
  already: number;
}

export function addMany(entries: readonly { key: string; name: string }[]): AddedPicks {
  const { picks } = readCookList();
  const next: Record<string, CookPick> = { ...picks };
  let added = 0;
  let already = 0;
  for (const entry of entries) {
    if (!isRecipeKey(entry.key)) continue;
    if (Object.hasOwn(next, entry.key)) {
      already += 1;
      continue;
    }
    if (Object.keys(next).length >= MAX_PICKS) break;
    next[entry.key] = { servings: 1, name: cleanName(entry.name) };
    added += 1;
  }
  if (added > 0) commit(next, { kind: "add", count: added, already, before: picks });
  return { added, already };
}

export function clearAll(): void {
  const { picks } = readCookList();
  const count = Object.keys(picks).length;
  if (count === 0) return;
  commit({}, { kind: "clear", count, before: picks });
}

export function undoLast(): void {
  const { undo } = readCookList();
  if (undo) commit(undo.before, null);
}

export function setServings(key: string, servings: number): void {
  const { picks } = readCookList();
  if (!Object.hasOwn(picks, key)) return;
  const pick = picks[key];
  const next = clampServings(servings);
  if (pick.servings === next) return;
  commit({ ...picks, [key]: { ...pick, servings: next } }, null);
}

function subscribe(onChange: () => void): () => void {
  const fromOtherTab = () => {
    syncCookList();
    onChange();
  };
  window.addEventListener(COOK_EVENT, onChange);
  window.addEventListener("storage", fromOtherTab);
  return () => {
    window.removeEventListener(COOK_EVENT, onChange);
    window.removeEventListener("storage", fromOtherTab);
  };
}

export function useCookList(): CookSnapshot {
  return useSyncExternalStore(subscribe, readCookList, () => EMPTY_COOK);
}

export function isPicked(key: string): boolean {
  return Object.hasOwn(readCookList().picks, key);
}

export function servingsOf(key: string): number {
  const { picks } = readCookList();
  return Object.hasOwn(picks, key) ? picks[key].servings : 0;
}

export function useIsPicked(key: string): boolean {
  return useSyncExternalStore(
    subscribe,
    () => isPicked(key),
    () => false,
  );
}

export function useServings(key: string): number {
  return useSyncExternalStore(
    subscribe,
    () => servingsOf(key),
    () => 0,
  );
}
