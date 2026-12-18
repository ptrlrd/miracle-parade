import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "..", "app", "globals.css"), "utf8");
const JAPANESE = /font-jp|Hiragino|Yu Gothic|Meiryo/;

function rule(selector: string): string {
  const escaped = selector.replace(/[()]/g, "\\$&");
  const found = new RegExp(`\\n  ${escaped} \\{([^}]*--font-sans[^}]*)\\}`).exec(css);
  expect(found, selector).not.toBeNull();
  return found?.[1] ?? "";
}

describe("font stacks", () => {
  it("keep every Japanese face out of the default and the other CJK stacks", () => {
    const theme = css.slice(css.indexOf("--font-sans:"), css.indexOf("--text-micro:"));
    for (const block of [theme, rule(":lang(zh-Hans)"), rule(":lang(zh-Hant)"), rule(":lang(ko)")]) {
      expect(block).not.toMatch(JAPANESE);
    }
  });

  it("give Japanese pages Zen Maru Gothic and the Japanese system faces", () => {
    expect(rule(":lang(ja)")).toMatch(/font-jp/);
    expect(rule(":lang(ja)")).toMatch(/Hiragino/);
  });

  it("end each CJK stack in the system fonts of its own language", () => {
    expect(rule(":lang(zh-Hans)")).toMatch(/PingFang SC[\s\S]*Microsoft YaHei[\s\S]*Noto Sans CJK SC/);
    expect(rule(":lang(zh-Hant)")).toMatch(/PingFang TC[\s\S]*Microsoft JhengHei[\s\S]*Noto Sans CJK TC/);
    expect(rule(":lang(ko)")).toMatch(/Apple SD Gothic Neo[\s\S]*Malgun Gothic[\s\S]*Noto Sans CJK KR/);
  });

  it("keeps Baloo 2, which has no Cyrillic, out of the Russian stacks", () => {
    const russian = rule(":lang(ru)");
    expect(russian).toMatch(/--font-display/);
    expect(russian).not.toMatch(/font-heading/);
    expect(russian).not.toMatch(JAPANESE);
  });

  it("lets headings with a lang attribute keep the display stack", () => {
    expect(css).toMatch(/\[lang\]:not\(html, h1, h2, h3\) \{\s*font-family: var\(--font-sans\)/);
    expect(css).toMatch(/h1,\s*h2,\s*h3 \{\s*font-family: var\(--font-display\)/);
  });
});
