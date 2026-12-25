import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const pages = globSync("app/**/page.tsx").map((file) => file.replaceAll("\\", "/"));
const placeholderPages = pages.filter((file) =>
  /buildTimeSlugs\(|return \[\{[^}]*: "-"/.test(readFileSync(file, "utf8")),
);

describe("pages rendered on their first request", () => {
  it("finds the detail pages", () => {
    expect(placeholderPages.length).toBeGreaterThanOrEqual(18);
    expect(placeholderPages).toContain("app/[locale]/furniture/[slug]/page.tsx");
  });

  it.each(placeholderPages)("%s waits for the whole page instead of sending a shell without a title", async (file) => {
    const source = readFileSync(file, "utf8");
    const names = [...file.split("[locale]")[1].matchAll(/\[(\w+)\]/g)].map((match) => match[1]);
    const declared = /export const unstable_paramMatching = \{([^}]*)\};/.exec(source)?.[1] ?? "";
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(declared).toContain(`${name}: "blocking"`);
  });
});
