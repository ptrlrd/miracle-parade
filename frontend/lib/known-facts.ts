import type { Field } from "@/types/game-data";

export function known<T>(field: Field<unknown>, row: T): T[] {
  return field.value === null ? [] : [row];
}
