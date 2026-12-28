"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useAccount } from "@/app/components/account/account-store";
import { Button } from "@/app/components/ui";
import { MARK_HASH, type MarkOutcome } from "./mark-hash";

const MarkSpots = dynamic(() => import("./MarkSpots"), { ssr: false });

export function MarkSpotsEntry({ islet }: { islet: string }) {
  const t = useTranslations("isletMap.mark");
  const account = useAccount();
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState<MarkOutcome | null>(null);
  const allowed = account.status === "signedIn" && account.me.permissions.publishDirectly;

  useEffect(() => {
    if (!allowed) return;
    const read = () => {
      if (window.location.hash === MARK_HASH) setOpen(true);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [allowed]);

  const close = useCallback((result: Promise<MarkOutcome>) => {
    setOpen(false);
    if (window.location.hash === MARK_HASH) {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
    void result.then(setOutcome);
  }, []);

  if (!allowed && !open) return null;
  return (
    <div className="mt-3 flex flex-col items-start gap-2">
      <Button
        variant="secondary"
        size="compact"
        aria-haspopup="dialog"
        onClick={() => {
          setOutcome(null);
          setOpen(true);
        }}
      >
        {t("open")}
      </Button>
      <p role="status" className="max-w-measure text-small empty:hidden">
        {outcome &&
          (outcome.waiting > 0
            ? t("failed", { count: outcome.waiting })
            : outcome.saved
              ? t("after")
              : "")}
      </p>
      {open && <MarkSpots start={islet} onClose={close} />}
    </div>
  );
}
