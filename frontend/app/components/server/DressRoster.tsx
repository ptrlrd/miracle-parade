import type { ReactNode } from "react";
import { DressRosterProvider } from "@/app/components/character/dress-roster-context";
import { listEntities } from "@/lib/api";
import { publicDressCharacters } from "@/lib/dress-roster";

export async function DressRoster({ children }: { children: ReactNode }) {
  const neighbors = await listEntities("neighbor").catch(() => []);
  return <DressRosterProvider characters={publicDressCharacters(neighbors)}>{children}</DressRosterProvider>;
}
