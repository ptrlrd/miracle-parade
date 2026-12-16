"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { useResetHour } from "@/app/components/server/server-store";
import { disablePush, enablePush, pushStatus, type PushStatus } from "./push";

export interface ResetReminders {
  status: PushStatus | null;
  busy: boolean;
  turnOn: () => void;
  turnOff: () => void;
}

export function useResetReminders(): ResetReminders {
  const locale = useLocale();
  const resetHour = useResetHour();
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void pushStatus().then((next) => {
      if (alive) setStatus(next);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (status !== "on") return;
    void enablePush(locale, resetHour).catch(() => undefined);
  }, [status, locale, resetHour]);

  const change = (action: () => Promise<PushStatus>) => {
    setBusy(true);
    void action()
      .then(setStatus)
      .catch(() => setStatus("unavailable"))
      .finally(() => setBusy(false));
  };

  return {
    status,
    busy,
    turnOn: () => change(() => enablePush(locale, resetHour)),
    turnOff: () => change(disablePush),
  };
}
