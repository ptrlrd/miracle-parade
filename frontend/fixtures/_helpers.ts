import type {
  EntityBase,
  HiddenVisibility,
  EntityKind,
  EntityRef,
  Field,
  Localized,
} from "@/types/game-data";

export function ref<K extends EntityKind>(kind: K, slug: string): EntityRef<K> {
  return { kind, id: `${kind}.${slug}` };
}

export function known<T>(game: T): Field<T> {
  return { game, value: game };
}

export function corrected<T>(game: T, override: T): Field<T> {
  return { game, override, value: override };
}

export function curated<T>(override: T): Field<T> {
  return { override, value: override };
}

export function unknown<T>(): Field<T> {
  return { value: null };
}

export function en(text: string, jpn?: string): Localized {
  return jpn ? { eng: text, jpn } : { eng: text };
}

interface BaseInput {
  name: string;
  jpn?: string;
  description: string;
  patch?: string;
  notes?: string;
  hidden?: HiddenVisibility;
}

export function base<K extends EntityKind>(
  kind: K,
  slug: string,
  input: BaseInput,
): EntityBase<K> {
  return {
    id: `${kind}.${slug}`,
    slug,
    kind,
    catalogNo: 0,
    name: en(input.name, input.jpn),
    description: en(input.description),
    visibility: input.hidden ?? "public",
    addedInPatch: input.patch ?? "0.1",
    ...(input.notes ? { notes: en(input.notes) } : {}),
  };
}
