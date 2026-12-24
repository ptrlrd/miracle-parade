"use client";

import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

const clientPath = (): string => window.location.pathname;
const serverPath = (): string => "";

export function useActualPath(): string {
  return useSyncExternalStore(subscribe, clientPath, serverPath);
}
