import { DATA_PAGES } from "./address-aliases";
import { exactMoveRules } from "./retired-rules";
import { RETIRED_TABLES, retiredRedirect } from "./retired-tables";
import type { MovedRule } from "./moved-routes";

export function guessedRules(): MovedRule[] {
  const retired = Object.keys(RETIRED_TABLES).flatMap((key) =>
    exactMoveRules(`/data/${key}.json`, retiredRedirect(key)),
  );
  const listed = Object.entries(DATA_PAGES)
    .filter(([name]) => !(name in RETIRED_TABLES))
    .flatMap(([name, destination]) => [
      ...exactMoveRules(`/data/${name}`, destination),
      ...exactMoveRules(`/data/${name}.json`, destination),
    ]);
  return [...retired, ...listed];
}
