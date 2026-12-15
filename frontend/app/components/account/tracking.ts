import { useCallback } from "react";
import { useAccount } from "./account-store";

export const TRACK_PROMPT_EVENT = "mp-track-prompt";

export function useCanTrack(): boolean {
  return useAccount().status === "signedIn";
}

export function useTracking(): (record: () => void) => void {
  const status = useAccount().status;
  return useCallback(
    (record) => {
      if (status === "signedIn" || status === "loading") record();
      else window.dispatchEvent(new Event(TRACK_PROMPT_EVENT));
    },
    [status],
  );
}
