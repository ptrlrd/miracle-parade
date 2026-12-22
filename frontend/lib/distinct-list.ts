const LIST_SEPARATOR = ", ";

export function distinctList(value: string): string {
  const parts = value.split(LIST_SEPARATOR);
  const kept = parts.filter((part, at) => parts.indexOf(part) === at);
  return kept.length === parts.length ? value : kept.join(LIST_SEPARATOR);
}
