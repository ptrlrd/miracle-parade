import { RETIRED_SECTIONS, RETIRED_TABLES, retiredHref } from "@/lib/retired-tables";

const FORWARD_SCRIPT = `(function(l,m){function go(){var h;try{h=decodeURIComponent(location.hash.slice(1))}catch(x){return}var t=m[h];if(!t||document.getElementById(h))return;var p=location.pathname;var at=p.indexOf(l);location.replace((at>0?p.slice(0,at):"")+t)}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",go);else go()})(`;

export function forwardedSections(landing: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const [at, home] of Object.entries(RETIRED_SECTIONS)) {
    const [table, section] = at.split("/");
    const landed = RETIRED_TABLES[table];
    if (landed?.path === landing && home.path !== landing) found[section] = retiredHref(home);
  }
  return found;
}

export function forwardedLandings(): string[] {
  return [...new Set(Object.values(RETIRED_TABLES).map((home) => home.path))].filter(
    (landing) => Object.keys(forwardedSections(landing)).length > 0,
  );
}

export function forwardScript(landing: string): string {
  return `${FORWARD_SCRIPT}${JSON.stringify(landing)},${JSON.stringify(forwardedSections(landing))})`;
}
