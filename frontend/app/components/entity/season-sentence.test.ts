import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { formatterFor } from "@/i18n/format";
import type { Locale } from "@/i18n/locales";
import type { Voice } from "@/i18n/voices";
import messages from "@/messages/eng.json";
import { seasonEndSentence } from "./season-sentence";

const t = createTranslator({ locale: "en" as Locale, messages }) as unknown as Voice["t"];
const at = Date.parse("2027-02-22T23:59:59+08:00");

describe("the sentence about a season's end", () => {
  const english = { t, format: formatterFor("eng") };

  it("names the day ahead of the end and looks back after it", () => {
    expect(seasonEndSentence({ at, over: false }, english)).toBe(
      "The season ends February 22. After that you can't claim its Keepsakes.",
    );
    expect(seasonEndSentence({ at, over: true }, english)).toBe(
      "The season ended February 22, 2027. You can no longer claim its Keepsakes.",
    );
  });

  it("writes the date the way the page's language does", () => {
    expect(seasonEndSentence({ at, over: false }, { t, format: formatterFor("deu") })).toContain("22. Februar");
  });
});
