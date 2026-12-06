import { useCallback } from "react";
import { useRouter } from "@/i18n/navigation";
import { useAccount } from "./account-store";

export function useTracking(): (record: () => void) => void {
  const status = useAccount().status;
  const router = useRouter();
  return useCallback(
    (record) => {
      if (status === "signedIn" || status === "loading") record();
      else router.push("/account");
    },
    [status, router],
  );
}
