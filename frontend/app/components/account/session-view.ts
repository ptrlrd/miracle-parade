import { useSyncExternalStore } from "react";
import { getSyncedUser, isSyncedFor, subscribeSyncedUser } from "@/lib/synced-user";
import { useAccount } from "./account-store";

export type SessionView = "pending" | "signedIn" | "signedOut";

export function useSessionView(): SessionView {
  const account = useAccount({ eager: true });
  if (account.status === "idle" || account.status === "loading") return "pending";
  return account.status === "signedIn" ? "signedIn" : "signedOut";
}

export function useProfileSynced(): boolean {
  const account = useAccount({ eager: true });
  const synced = useSyncExternalStore(subscribeSyncedUser, getSyncedUser, () => null);
  return account.status === "signedIn" && isSyncedFor(account.me.user.id, synced);
}
