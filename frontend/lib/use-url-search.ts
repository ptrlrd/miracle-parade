"use client";

import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

const clientSearch = (): string => window.location.search.slice(1);
const serverSearch = (): string => "";

export function useUrlSearch(): string {
  return useSyncExternalStore(subscribe, clientSearch, serverSearch);
}
