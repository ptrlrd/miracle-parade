"use client";

import { Suspense, useState, useSyncExternalStore, type ReactNode } from "react";

const neverChanges = () => () => {};

function useCameWithTheDocument(): boolean {
  const inDocument = useSyncExternalStore(
    neverChanges,
    () => false,
    () => true,
  );
  return useState(inDocument)[0];
}

export function ContentBoundary({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  if (useCameWithTheDocument()) return children;
  return <Suspense fallback={fallback}>{children}</Suspense>;
}
