"use client";

import { useSyncExternalStore } from "react";

const PHONE = "(max-width: 63.999rem)";

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const isPhone = () => window.matchMedia(PHONE).matches;
const onServer = () => false;

export function usePhoneLayout(): boolean {
  return useSyncExternalStore(subscribe, isPhone, onServer);
}
