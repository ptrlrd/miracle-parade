import type { Element, ElementContent, Root, RootContent } from "hast";

export const STACK_MIN_COLUMNS = 3;
export const COLLAPSE_OVER_ROWS = 12;
export const COLLAPSED_ROWS = 8;

const NUMERIC = /^[+\-−]?\d[\d.,\s]*(?:%|x|×)?$/;

type Node = Root | RootContent | ElementContent;

function textOf(node: Node): string {
  if (node.type === "text") return node.value;
  if ("children" in node) return node.children.map(textOf).join("");
  return "";
}

function elementsNamed(node: Node, names: string[], found: Element[] = []): Element[] {
  if (node.type === "element" && names.includes(node.tagName)) found.push(node);
  if ("children" in node) for (const child of node.children) elementsNamed(child, names, found);
  return found;
}

function cellsOf(row: Element): Element[] {
  return row.children.filter(
    (child): child is Element => child.type === "element" && (child.tagName === "td" || child.tagName === "th"),
  );
}

export function isNumericText(text: string): boolean {
  return NUMERIC.test(text.trim());
}

function labelTable(table: Element) {
  const head = elementsNamed(table, ["thead"])[0];
  const body = elementsNamed(table, ["tbody"])[0];
  const headCells = head ? cellsOf(elementsNamed(head, ["tr"])[0] ?? { type: "element", tagName: "tr", properties: {}, children: [] }) : [];
  const rows = body ? elementsNamed(body, ["tr"]) : [];
  const columns = headCells.length;
  const numeric = headCells.map((_, index) => {
    const texts = rows.map((row) => textOf(cellsOf(row)[index] ?? { type: "text", value: "" }).trim());
    return texts.length > 0 && texts.every((text) => text === "" || isNumericText(text)) && texts.some(Boolean);
  });
  const labels = headCells.map((cell) => textOf(cell).trim());
  for (const row of rows) {
    cellsOf(row).forEach((cell, index) => {
      cell.properties = {
        ...cell.properties,
        ...(labels[index] ? { dataLabel: labels[index] } : {}),
        ...(numeric[index] ? { dataNum: "" } : {}),
      };
    });
  }
  headCells.forEach((cell, index) => {
    if (numeric[index]) cell.properties = { ...cell.properties, dataNum: "" };
  });
  rows.forEach((row, index) => {
    if (rows.length > COLLAPSE_OVER_ROWS && index >= COLLAPSED_ROWS) {
      row.properties = { ...row.properties, dataExtra: "" };
    }
  });
  table.properties = {
    ...table.properties,
    ...(columns >= STACK_MIN_COLUMNS ? { dataStack: "" } : {}),
    dataRows: String(rows.length),
  };
}

function walk(node: Node) {
  if (node.type === "element" && node.tagName === "table") labelTable(node);
  if ("children" in node) for (const child of node.children) walk(child);
}

export function rehypeTableLabels() {
  return (tree: Root) => walk(tree);
}
