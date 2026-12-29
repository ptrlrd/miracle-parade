import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

const globals = readFileSync(join(__dirname, "..", "app", "globals.css"), "utf8");
const themes = [...globals.matchAll(/^@theme[^{]*\{[\s\S]*?^\}/gm)].map(([block]) => block).join("\n");
const tailwind = dirname(createRequire(import.meta.url).resolve("tailwindcss/package.json"));

async function rule(name: string): Promise<string> {
  const { build } = await compile(`@import "tailwindcss/utilities";\n${themes}`, {
    loadStylesheet: async (id, base) => {
      const path = join(tailwind, id.replace("tailwindcss/", "").replace(/(\.css)?$/, ".css"));
      return { path, base, content: readFileSync(path, "utf8") };
    },
  });
  const css = build([name]);
  return [...css.matchAll(new RegExp(`^\\s*\\.${name} \\{([^}]*)\\}`, "gm"))].map(([, body]) => body.replace(/\s+/g, " ").trim()).join(" | ");
}

describe("spacing tokens", () => {
  it("leaves the display classes as display values only", async () => {
    expect(themes).toContain("--spacing-gutter");
    expect(await rule("inline-block")).toBe("display: inline-block;");
    expect(await rule("inline-flex")).toBe("display: inline-flex;");
  });
});
