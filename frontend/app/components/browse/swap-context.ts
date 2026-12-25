import { createContext } from "react";

export interface SwapView {
  ids: string[];
  onlyFound: boolean;
  setOnlyFound: (on: boolean) => void;
  clearQuery: () => void;
}

export const SwapContext = createContext<SwapView | null>(null);
