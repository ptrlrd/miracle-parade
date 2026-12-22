"use client";

import { BrowseGrid } from "./BrowseResults";
import type { PreviewHandlers } from "./HoverPreview";
import type { BrowseCard, BrowseConfig } from "./types";

const quiet = () => {};
const NO_HANDLERS: PreviewHandlers = {
  onPointerEnter: quiet,
  onPointerLeave: quiet,
  onFocus: quiet,
  onBlur: quiet,
};

const noHandlers = () => NO_HANDLERS;

export function PagedGrid({ cards, config }: { cards: BrowseCard[]; config: BrowseConfig }) {
  return <BrowseGrid items={cards} config={config} handlersFor={noHandlers} />;
}
