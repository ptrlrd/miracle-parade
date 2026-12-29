"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { DressCharacter } from "@/lib/dress-characters";

const DressRosterContext = createContext<readonly DressCharacter[] | null>(null);

export function DressRosterProvider({
  characters,
  children,
}: {
  characters: readonly DressCharacter[];
  children: ReactNode;
}) {
  return <DressRosterContext.Provider value={characters}>{children}</DressRosterContext.Provider>;
}

export function useDressRoster(): readonly DressCharacter[] {
  const characters = useContext(DressRosterContext);
  if (!characters) throw new Error("The dress roster is missing.");
  return characters;
}
