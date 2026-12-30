import { useEffect, useSyncExternalStore } from "react";
import { readAnimIndex, type AnimIndex } from "@/lib/character-actions";
import { MODELS_URL } from "@/lib/site";
import { CHARACTER_URL } from "./manifest-store";

export type ActionsState =
  | { status: "idle" | "loading" | "missing" }
  | { status: "ready"; index: AnimIndex };

export const RETRY_AFTER_FAILURE_MS = 2_000;
export const LONGEST_RETRY_WAIT_MS = 60_000;
export const RETRY_AFTER_NOT_THERE_MS = 5 * 60_000;

const IDLE: ActionsState = { status: "idle" };

let state: ActionsState = IDLE;
let retryAt = 0;
let failures = 0;
const listeners = new Set<() => void>();

function set(next: ActionsState): void {
  state = next;
  for (const listener of listeners) listener();
}

function missing(wait: number): void {
  retryAt = Date.now() + wait;
  set({ status: "missing" });
}

function failed(): void {
  failures += 1;
  missing(Math.min(LONGEST_RETRY_WAIT_MS, RETRY_AFTER_FAILURE_MS * 2 ** (failures - 1)));
}

async function load(): Promise<void> {
  set({ status: "loading" });
  try {
    const response = await fetch(`${CHARACTER_URL}/anim/index.json`);
    if (response.status === 404 || response.status === 410) return missing(RETRY_AFTER_NOT_THERE_MS);
    const index = response.ok ? readAnimIndex(await response.json()) : null;
    if (!index) return failed();
    failures = 0;
    set({ status: "ready", index });
  } catch {
    failed();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function actionsState(): ActionsState {
  return state;
}

export function askForActions(): void {
  if (!MODELS_URL) {
    if (state.status === "idle") set({ status: "missing" });
    return;
  }
  const due = state.status === "missing" && Date.now() >= retryAt;
  if (state.status === "idle" || due) void load();
}

export function useCharacterActions(wanted = true): ActionsState {
  const current = useSyncExternalStore(subscribe, actionsState, () => IDLE);
  useEffect(() => {
    if (wanted) askForActions();
  }, [wanted]);
  return current;
}
