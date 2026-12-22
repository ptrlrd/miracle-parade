import { describe, expect, it } from "vitest";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import type { Element, Root, RootContent } from "hast";
import { isNumericText, rehypeTableLabels } from "./table-labels";

async function table(markdown: string): Promise<Element> {
  const processor = unified().use(remarkParse).use(remarkGfm).use(remarkRehype).use(rehypeTableLabels);
  const tree = (await processor.run(processor.parse(markdown))) as Root;
  const found = (node: Root | RootContent): Element | null => {
    if (node.type === "element" && node.tagName === "table") return node;
    if ("children" in node) {
      for (const child of node.children) {
        const hit = found(child);
        if (hit) return hit;
      }
    }
    return null;
  };
  const result = found(tree);
  if (!result) throw new Error("no table");
  return result;
}

function cells(root: Element, tag: string): Element[] {
  const out: Element[] = [];
  const visit = (node: Element) => {
    for (const child of node.children) {
      if (child.type !== "element") continue;
      if (child.tagName === tag) out.push(child);
      visit(child);
    }
  };
  visit(root);
  return out;
}

describe("table labels", () => {
  it("recognizes numeric text", () => {
    expect(isNumericText("1,200")).toBe(true);
    expect(isNumericText("45%")).toBe(true);
    expect(isNumericText("Lv 3")).toBe(false);
  });

  it("labels cells from the header and marks numeric columns", async () => {
    const root = await table("| Name | Cost | Note |\n|---|---|---|\n| Oak | 100 | Fine |\n| Elm | 20 | Ok |");
    const tds = cells(root, "td");
    expect(tds[1].properties.dataLabel).toBe("Cost");
    expect(tds[1].properties.dataNum).toBe("");
    expect(tds[2].properties.dataNum).toBeUndefined();
    expect(root.properties.dataStack).toBe("");
    expect(root.properties.dataRows).toBe("2");
  });

  it("does not stack two-column tables", async () => {
    const root = await table("| A | B |\n|---|---|\n| x | y |");
    expect(root.properties.dataStack).toBeUndefined();
  });

  it("marks rows past the first eight on long tables", async () => {
    const rows = Array.from({ length: 13 }, (_, index) => `| r${index} | ${index} | z |`).join("\n");
    const root = await table(`| A | B | C |\n|---|---|---|\n${rows}`);
    const trs = cells(root, "tr").filter((row) => cells(row, "td").length > 0);
    expect(trs.filter((row) => row.properties.dataExtra === "").length).toBe(5);
    expect(trs[7].properties.dataExtra).toBeUndefined();
    expect(trs[8].properties.dataExtra).toBe("");
  });
});
