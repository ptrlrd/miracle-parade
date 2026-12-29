import { useCallback, useEffect, useState, type RefCallback } from "react";

export const RETRY_AFTER_MS = 2000;

export type PictureTry = "first" | "waiting" | "second" | "failed";

const AFTER_ERROR: Record<PictureTry, PictureTry> = {
  first: "waiting",
  waiting: "waiting",
  second: "failed",
  failed: "failed",
};

export const afterError = (current: PictureTry): PictureTry => AFTER_ERROR[current];

export function retryLater(current: PictureTry, retry: () => void): (() => void) | undefined {
  if (current !== "waiting") return undefined;
  const timer = setTimeout(retry, RETRY_AFTER_MS);
  return () => clearTimeout(timer);
}

export interface RetriedPicture {
  attempt: number;
  ref: RefCallback<HTMLImageElement>;
  onError: () => void;
}

export function useRetriedPicture(): RetriedPicture | null {
  const [current, setCurrent] = useState<PictureTry>("first");
  const onError = useCallback(() => setCurrent(afterError), []);
  const ref = useCallback(
    (picture: HTMLImageElement | null) => {
      if (picture?.complete && picture.naturalWidth === 0) onError();
    },
    [onError],
  );
  useEffect(() => retryLater(current, () => setCurrent("second")), [current]);
  return current === "failed" ? null : { attempt: current === "second" ? 2 : 1, ref, onError };
}
