"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { isPrivatePath } from "@/lib/private-paths";

export function PublicPagesOnly({ children }: { children: ReactNode }) {
  return isPrivatePath(usePathname() ?? "") ? null : children;
}
