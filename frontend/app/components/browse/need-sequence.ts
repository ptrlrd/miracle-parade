import type { BrowseNeedPart } from "./types";

export type NeedToken = { type: "part"; part: BrowseNeedPart } | { type: "either" };

export function needSequence(parts: readonly BrowseNeedPart[]): NeedToken[] {
  return parts.flatMap((part, index): NeedToken[] =>
    index === 0 ? [{ type: "part", part }] : [{ type: "either" }, { type: "part", part }],
  );
}
