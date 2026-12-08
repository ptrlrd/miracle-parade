"use client";

import { useSyncExternalStore } from "react";
import {
  COMMUNITY_SECTIONS_FILE,
  readCommunitySections,
  type CommunitySection,
} from "@/lib/community";

const NONE: CommunitySection[] = [];

let known: CommunitySection[] = NONE;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function load(): void {
  loading ??= fetch(COMMUNITY_SECTIONS_FILE)
    .then((response) => (response.ok ? response.json() : []))
    .then((body: unknown) => {
      const sections = readCommunitySections(body);
      known = sections.length > 0 ? sections : NONE;
      for (const listener of listeners) listener();
    })
    .catch(() => {
      loading = null;
    });
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  load();
  return () => {
    listeners.delete(onChange);
  };
}

const current = () => known;
const none = () => NONE;

export function useCommunitySections(): CommunitySection[] {
  return useSyncExternalStore(subscribe, current, none);
}
