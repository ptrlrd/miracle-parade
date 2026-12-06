"use client";

import { createContext, type FocusEvent, type PointerEvent } from "react";
import type { BrowseLink } from "./types";

export interface PreviewHandlers {
  onPointerEnter: (event: PointerEvent<HTMLElement>) => void;
  onPointerLeave: () => void;
  onFocus: (event: FocusEvent<HTMLElement>) => void;
  onBlur: () => void;
}

export const LinkPreviewContext = createContext<((link: BrowseLink) => PreviewHandlers) | null>(
  null,
);
