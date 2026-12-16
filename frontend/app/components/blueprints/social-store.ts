import { useEffect, useSyncExternalStore } from "react";
import { useAccount } from "@/app/components/account/account-store";
import { editorApi } from "@/lib/editor-api";
import type { CreatorProfile, MyCollection, SocialMe } from "@/lib/blueprints";

export type Social =
  | { status: "idle" | "loading" | "signedOut" | "unavailable" }
  | { status: "ready"; userId: string; me: SocialMe };

const IDLE: Social = { status: "idle" };
let state: Social = IDLE;
let loadingFor: string | null = null;
const listeners = new Set<() => void>();

function set(next: Social): void {
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function load(userId: string): Promise<void> {
  loadingFor = userId;
  if (state.status !== "ready" || state.userId !== userId) set({ status: "loading" });
  try {
    const me = await editorApi.blueprintSocial();
    if (loadingFor === userId) set({ status: "ready", userId, me });
  } catch {
    if (loadingFor === userId) set({ status: "unavailable" });
  }
}

export function reloadSocial(): void {
  if (state.status === "ready") void load(state.userId);
}

export function updateSocial(change: (me: SocialMe) => SocialMe): void {
  if (state.status === "ready") set({ ...state, me: change(state.me) });
}

export function setProfile(profile: CreatorProfile): void {
  updateSocial((me) => ({ ...me, profile }));
}

export function setFollowing(handle: string, following: boolean): void {
  updateSocial((me) => ({
    ...me,
    following: following ? [...new Set([...me.following, handle])] : me.following.filter((each) => each !== handle),
  }));
}

export function setUnread(unread: number): void {
  updateSocial((me) => ({ ...me, unread }));
}

export function useSocial({ eager = false }: { eager?: boolean } = {}): Social {
  const account = useAccount({ eager });
  const userId = account.status === "signedIn" ? account.me.user.id : null;
  const social = useSyncExternalStore(subscribe, () => state, () => IDLE);
  useEffect(() => {
    if (userId && loadingFor !== userId) void load(userId);
  }, [userId]);
  if (account.status === "signedOut") return { status: "signedOut" };
  if (account.status === "unavailable") return { status: "unavailable" };
  if (!userId) return account.status === "idle" ? IDLE : { status: "loading" };
  return social.status === "ready" && social.userId !== userId ? { status: "loading" } : social;
}

let collections: { userId: string; list: MyCollection[] } | null = null;
const collectionListeners = new Set<() => void>();

function setCollections(next: typeof collections): void {
  collections = next;
  for (const listener of collectionListeners) listener();
}

export async function loadCollections(userId: string): Promise<MyCollection[]> {
  if (collections?.userId === userId) return collections.list;
  const found = await editorApi.myCollections();
  setCollections({ userId, list: found.collections });
  return found.collections;
}

export function changeCollections(change: (list: MyCollection[]) => MyCollection[]): void {
  if (collections) setCollections({ ...collections, list: change(collections.list) });
}

export function forgetCollections(): void {
  setCollections(null);
}

export function useCollections(userId: string | null): MyCollection[] | null {
  const current = useSyncExternalStore(
    (listener) => {
      collectionListeners.add(listener);
      return () => collectionListeners.delete(listener);
    },
    () => collections,
    () => null,
  );
  return userId && current?.userId === userId ? current.list : null;
}
