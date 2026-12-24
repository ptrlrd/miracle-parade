import { useCallback, useSyncExternalStore } from "react";
import type { RecipeFinderData } from "@/lib/recipe-finder";

const loaded = new Map<string, RecipeFinderData>();
const loading = new Map<string, Promise<void>>();
const failed = new Set<string>();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function validFinderData(data: unknown): RecipeFinderData | null {
  const { recipes, ingredients, unrecorded } = (data ?? {}) as Partial<RecipeFinderData>;
  const sound =
    Array.isArray(recipes) &&
    Array.isArray(ingredients) &&
    recipes.every((recipe) => typeof recipe?.key === "string" && Array.isArray(recipe.needs)) &&
    ingredients.every((item) => typeof item?.key === "string" && typeof item.name === "string");
  return sound ? { recipes, ingredients, ...(Array.isArray(unrecorded) ? { unrecorded } : {}) } : null;
}

export async function fetchFinderData(url: string): Promise<RecipeFinderData> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Finder index answered ${response.status}`);
  const data = validFinderData(await response.json());
  if (!data) throw new Error("Finder index has no usable data");
  return data;
}

export function requestFinderData(url: string): void {
  if (loaded.has(url) || loading.has(url)) return;
  failed.delete(url);
  const pending = fetchFinderData(url)
    .then((data) => {
      loaded.set(url, data);
    })
    .catch(() => {
      failed.add(url);
    })
    .finally(() => {
      loading.delete(url);
      notify();
    });
  loading.set(url, pending);
  notify();
}

export function useFinderData(url: string): {
  data: RecipeFinderData | null;
  failed: boolean;
  request: () => void;
} {
  const data = useSyncExternalStore(
    subscribe,
    () => loaded.get(url) ?? null,
    () => null,
  );
  const hasFailed = useSyncExternalStore(
    subscribe,
    () => failed.has(url) && !loading.has(url),
    () => false,
  );
  const request = useCallback(() => requestFinderData(url), [url]);
  return { data, failed: hasFailed, request };
}
