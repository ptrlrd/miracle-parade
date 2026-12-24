import { useEffect, useSyncExternalStore } from "react";
import { ApiError, editorApi, setCsrfToken, type Me } from "@/lib/editor-api";

export type Account =
  | { status: "idle" | "loading" }
  | { status: "unavailable" }
  | { status: "signedOut" }
  | { status: "signedIn"; me: Me };

const HINT_KEY = "mp-signed-in";
const MARKER_COOKIE = "mp_signed_in";
const IDLE: Account = { status: "idle" };

let state: Account = IDLE;
let asked = false;
const listeners = new Set<() => void>();

function set(next: Account): void {
  state = next;
  for (const listener of listeners) listener();
}

function hint(): boolean {
  try {
    return window.localStorage.getItem(HINT_KEY) === "1";
  } catch {
    return false;
  }
}

function takeMarker(): boolean {
  try {
    const found = document.cookie.split("; ").some((part) => part === `${MARKER_COOKIE}=1`);
    if (found) document.cookie = `${MARKER_COOKIE}=; Max-Age=0; Path=/`;
    return found;
  } catch {
    return false;
  }
}

function shouldAsk(): boolean {
  const marked = takeMarker();
  if (marked) setHint(true);
  return marked || hint();
}

function setHint(on: boolean): void {
  if (!on) takeMarker();
  try {
    if (on) window.localStorage.setItem(HINT_KEY, "1");
    else window.localStorage.removeItem(HINT_KEY);
  } catch {
  }
}

function signedInAs(me: Me): void {
  setCsrfToken(me.csrfToken);
  setHint(true);
  set({ status: "signedIn", me });
}

function signedOut(): void {
  setCsrfToken(null);
  setHint(false);
  set({ status: "signedOut" });
}

function refused(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

async function load(): Promise<void> {
  asked = true;
  takeMarker();
  if (state.status === "idle") set({ status: "loading" });
  try {
    signedInAs(await editorApi.me());
  } catch (error) {
    if (refused(error)) {
      signedOut();
    } else {
      setCsrfToken(null);
      asked = false;
      set({ status: "unavailable" });
    }
  }
}

export type SessionCheck = { answered: true; userId: string | null } | { answered: false };

export async function recheckAccount(): Promise<SessionCheck> {
  try {
    const me = await editorApi.me();
    signedInAs(me);
    return { answered: true, userId: me.user.id };
  } catch (error) {
    if (!refused(error)) return { answered: false };
    signedOut();
    return { answered: true, userId: null };
  }
}

export function refreshAccount(): Promise<void> {
  return load();
}

export interface SignOutSteps {
  before: () => Promise<void>;
  after: () => void;
}

let signOutSteps: SignOutSteps | null = null;

export function setSignOutSteps(steps: SignOutSteps | null): void {
  signOutSteps = steps;
}

export async function signOut(): Promise<void> {
  const steps = signOutSteps;
  let left = false;
  try {
    await steps?.before();
    await editorApi.signOut().catch((error) => {
      if (!refused(error)) throw error;
    });
    left = true;
  } finally {
    if (left) steps?.after();
    await load();
  }
}

export function subscribeAccount(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function askAccount(eager: boolean): void {
  if (!asked && (eager || shouldAsk())) void load();
}

export function currentAccount(): Account {
  return state;
}

export function useAccount({ eager = false }: { eager?: boolean } = {}): Account {
  const account = useSyncExternalStore(
    subscribeAccount,
    () => state,
    () => IDLE,
  );
  useEffect(() => {
    askAccount(eager);
  }, [eager]);
  return account;
}
