import { ASSETS_URL } from "./site";

export interface PlotKind {
  key: string;
  href: string;
  icon: string;
  label: string;
}

export interface Plots {
  kinds: PlotKind[];
  rows: PlotKind[][];
}

const DIVIDER = "---";
const ICON_FILE = /^[\w.-]+\.(?:webp|png)$/;
const KIND_LINE = /^(\S+)\s+(\/\S*)\s+(\S+)\s+(.+)$/;

function kindFrom(line: string): PlotKind | null {
  const found = KIND_LINE.exec(line);
  if (!found) return null;
  const [, key, href, file, label] = found;
  if (href.startsWith("//") || !ICON_FILE.test(file)) return null;
  return { key, href, icon: `${ASSETS_URL}/${file}`, label: label.trim() };
}

export function parsePlots(text: string): Plots | null {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const divider = lines.indexOf(DIVIDER);
  if (divider < 1 || divider === lines.length - 1) return null;
  const kinds = lines.slice(0, divider).map(kindFrom);
  if (kinds.some((kind) => kind === null)) return null;
  const byKey = new Map((kinds as PlotKind[]).map((kind) => [kind.key, kind]));
  const rows = lines
    .slice(divider + 1)
    .map((line) => line.split(/\s+/).map((key) => byKey.get(key)));
  if (rows.some((row) => row.some((kind) => kind === undefined))) return null;
  return { kinds: kinds as PlotKind[], rows: rows as PlotKind[][] };
}
