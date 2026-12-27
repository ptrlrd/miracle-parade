import { useCallback, useState, type RefCallback } from "react";

export interface LoadedIcon {
  src: string;
  ref: RefCallback<HTMLImageElement>;
  onError: () => void;
}

export function useIcon(src: string | undefined): LoadedIcon | null {
  const [broken, setBroken] = useState<string | null>(null);
  const fail = useCallback(() => setBroken(src ?? null), [src]);
  const check = useCallback(
    (picture: HTMLImageElement | null) => {
      if (picture?.complete && picture.naturalWidth === 0) fail();
    },
    [fail],
  );
  return src && src !== broken ? { src, ref: check, onError: fail } : null;
}
