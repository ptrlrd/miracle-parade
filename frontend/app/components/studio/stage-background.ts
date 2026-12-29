import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { updatePrefs } from "@/app/components/character/studio-prefs-store";
import {
  WARDROBE,
  backgroundFor,
  baseOfBackground,
  pictureOf,
  stagePicture,
  type BackgroundId,
  type PictureBackground,
  type Size,
} from "@/lib/studio-backgrounds";

export type LoadPicture = (id: string) => Promise<HTMLImageElement | null>;

export interface ShownPicture {
  picture: PictureBackground;
  image: HTMLImageElement;
}

const loaded = new Map<string, HTMLImageElement>();

export const loadPicture: LoadPicture = (id) => {
  const known = loaded.get(id);
  if (known) return Promise.resolve(known);
  return new Promise((done) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      loaded.set(id, image);
      done(image);
    };
    image.onerror = () => done(null);
    image.src = stagePicture(id);
  });
};

export type PickResult = "shown" | "failed" | "replaced";

export function backgroundPicker(load: LoadPicture) {
  let turn = 0;
  return async (id: BackgroundId, show: (id: BackgroundId, image: HTMLImageElement | null) => void): Promise<PickResult> => {
    const mine = ++turn;
    if (pictureOf(id) === null || id === WARDROBE) {
      show(id, null);
      return "shown";
    }
    const image = await load(id);
    if (mine !== turn) return "replaced";
    if (!image) return "failed";
    show(id, image);
    return "shown";
  };
}

export function useStageSize(stage: RefObject<HTMLElement | null>): Size | null {
  const [size, setSize] = useState<Size | null>(null);
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const next = { width: element.clientWidth, height: element.clientHeight };
      setSize((last) => (last && last.width === next.width && last.height === next.height ? last : next));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [stage]);
  return size;
}

export function useStageBackground(chosen: BackgroundId | null, size: Size | null, onFailed: () => void) {
  const id = backgroundFor(chosen, size);
  const [ready, setReady] = useState<{ id: BackgroundId; image: HTMLImageElement } | null>(null);
  const [loading, setLoading] = useState<BackgroundId | null>(null);
  const [run] = useState(() => backgroundPicker(loadPicture));
  const failed = useRef(onFailed);
  useEffect(() => {
    failed.current = onFailed;
  });

  useEffect(() => {
    if (pictureOf(id) === null) return;
    let current = true;
    void loadPicture(id).then((image) => {
      if (current && image) setReady({ id, image });
    });
    return () => {
      current = false;
    };
  }, [id]);

  const pick = useCallback(
    async (next: BackgroundId) => {
      setLoading(next);
      const result = await run(next, (background, image) => {
        if (image) setReady({ id: background, image });
        updatePrefs({ background });
      });
      if (result === "replaced") return;
      setLoading(null);
      if (result === "failed") failed.current();
    },
    [run],
  );

  const picture = pictureOf(id);
  const shown: ShownPicture | null = picture && ready?.id === id ? { picture, image: ready.image } : null;
  return { id, base: baseOfBackground(id), shown, loading, pick };
}
