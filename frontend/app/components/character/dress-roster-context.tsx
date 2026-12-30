"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { DressCharacter } from "@/lib/dress-characters";

const NOBODY: readonly DressCharacter[] = [];

const DressRosterContext = createContext(NOBODY);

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
  return useContext(DressRosterContext);
}
