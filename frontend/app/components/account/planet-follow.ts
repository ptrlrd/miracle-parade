import { currentAccount, refreshAccount, subscribeAccount } from "./account-store";
import { SYNC_KEY, hidePlayerDetails, somethingUnsent, takeLostProfileChange } from "./planet-owner";
import { startPlanetSession } from "./planet-session";
import type { AccountNotice } from "./sync-notes";

export function followAccount(onNotice: (notice: AccountNotice) => void): () => void {
  let userId: string | null = null;
  let stopSession: (() => void) | null = null;

  const follow = () => {
    const account = currentAccount();
    const next = account.status === "signedIn" ? account.me.user.id : null;
    if (next !== userId) {
      userId = next;
      stopSession?.();
      onNotice("accountChanged");
      stopSession = next === null ? null : startPlanetSession(next, onNotice);
    }
    if (account.status === "idle" || account.status === "signedOut") hidePlayerDetails();
    if (account.status === "signedOut" && somethingUnsent()) onNotice("signedOut");
    if (next === null && takeLostProfileChange()) onNotice("profileLost");
  };

  const onStorage = (event: StorageEvent) => {
    if (userId === null && event.key === SYNC_KEY && event.newValue !== null) void refreshAccount();
  };

  const unsubscribe = subscribeAccount(follow);
  window.addEventListener("storage", onStorage);
  follow();
  return () => {
    unsubscribe();
    window.removeEventListener("storage", onStorage);
    stopSession?.();
  };
}
