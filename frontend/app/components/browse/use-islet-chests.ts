import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { useAccount } from "@/app/components/account/account-store";
import { readFoundPending, useFoundMap, useFoundReady } from "@/app/components/found/found-store";
import { chestCount, chestsDone, leftToOpen, nextChestView, NO_CHEST_VIEW } from "@/lib/islet-chests";
import { getSyncedUser, isSyncedFor, subscribeSyncedUser } from "@/lib/synced-user";
import type { BrowseCard } from "./types";

const NO_ONE = () => null;

export interface IsletChestList {
  total: number;
  chests: number | null;
  rareChests: number | null;
  everyChest: boolean;
  settled: (isletId: string) => boolean;
}

export function useIsletChests(islets: readonly BrowseCard[] | null, onlyLeft: boolean): IsletChestList {
  const account = useAccount();
  const marks = useFoundMap();
  const ready = useFoundReady();
  const synced = useSyncExternalStore(subscribeSyncedUser, getSyncedUser, NO_ONE);
  const [view, setView] = useState(NO_CHEST_VIEW);
  const ids = useMemo(() => (islets ?? []).filter((islet) => islet.chests).map((islet) => islet.id), [islets]);
  const wanted = onlyLeft && ready ? marks : null;
  let current = view;
  if (wanted !== view.marks) {
    const accountRead = account.status === "signedIn" && isSyncedFor(account.me.user.id, synced);
    const pending = readFoundPending();
    current = nextChestView(view, wanted, ids, (key) => accountRead || pending[key]?.op === "add");
    setView(current);
  }
  const settled = useCallback(
    (isletId: string) => !ids.includes(isletId) || !leftToOpen(isletId, current),
    [ids, current],
  );
  const known = ready && account.status !== "loading";
  return {
    total: ids.length,
    chests: known ? chestCount(ids, "chest", marks) : null,
    rareChests: known ? chestCount(ids, "rare-chest", marks) : null,
    everyChest: ready && ids.length > 0 && ids.every((id) => chestsDone(id, marks)),
    settled,
  };
}
