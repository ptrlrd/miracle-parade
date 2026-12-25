"use client";

import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { BrowseDirectory, type BrowseDirectoryProps } from "./BrowseDirectory";

export interface BrowseMode {
  param: string;
  value: string;
  panel: ReactNode;
}

export function BrowseModeDirectory({ mode, ...props }: BrowseDirectoryProps & { mode?: BrowseMode }) {
  const asked = useSearchParams().get(mode?.param ?? "");
  return <BrowseDirectory {...props} swap={mode && asked === mode.value ? mode.panel : undefined} />;
}
