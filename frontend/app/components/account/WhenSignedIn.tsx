"use client";

import type { ReactNode } from "react";
import { useAccount } from "./account-store";

export function WhenSignedIn({ children }: { children: ReactNode }) {
  return useAccount().status === "signedIn" ? <>{children}</> : null;
}
