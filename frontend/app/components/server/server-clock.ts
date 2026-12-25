"use client";

import { useMemo, useSyncExternalStore } from "react";
import { subscribeSecond } from "@/app/components/calendar/minute-clock";
import { HOUR_MS, serverMoment, type ClockMoment } from "@/lib/server-clock";
import { useServer } from "./server-store";

const currentHour = () => Math.floor(Date.now() / HOUR_MS);
const serverNull = () => null;

export function useServerClock(): ClockMoment | null {
  const server = useServer();
  const hour = useSyncExternalStore(subscribeSecond, currentHour, serverNull);
  return useMemo(() => (hour === null ? null : serverMoment(hour * HOUR_MS, server)), [hour, server]);
}
