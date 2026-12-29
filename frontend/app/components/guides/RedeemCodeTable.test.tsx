import { createTranslator, NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import { homeCodes, readRedeemTable } from "@/lib/redeem-codes";
import eng from "@/messages/eng.json";

vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: "eng", messages: eng as never, namespace: namespace as never, timeZone: "UTC" }),
}));
vi.mock("@/i18n/server-format", () => ({
  getSiteFormatter: async () => ({
    number: String,
    dateTime: (value: Date, options: Intl.DateTimeFormatOptions) => value.toLocaleDateString("en-US", options),
  }),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("@/lib/api", () => ({ listEntities: async () => [] }));
vi.mock("./RedeemCodeMarks", () => ({
  CodeHaveBox: () => null,
  CodeReportButton: ({ code }: { code: string }) => <button>{`Report ${code}`}</button>,
}));

import { RedeemCodeTable } from "./RedeemCodeTable";

const TODAY = "2026-12-29";
const ENDED_BY_AN_ADMIN_TODAY = "2026-12-28T23:59:59+00:00";
const TABLE = {
  title: { eng: "Redeem codes" },
  sections: [
    {
      id: "codes",
      title: { eng: "Codes" },
      columns: [],
      rows: [
        { code: "ENDEDTODAY", state: "official", until: ENDED_BY_AN_ADMIN_TODAY, firstSeen: "2026-12-20" },
        { code: "OLDERCODE", state: "official", firstSeen: "2026-12-10" },
        { code: "NEWERCODE", state: "official", firstSeen: "2026-12-21" },
      ],
    },
  ],
} as unknown as DataTable;

async function rowOf(code: string): Promise<string> {
  const codes = readRedeemTable(TABLE).filter((each) => each.code === code);
  const table = await RedeemCodeTable({ codes, today: TODAY, locale: "eng" });
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng as never} timeZone="UTC">
      {table}
    </NextIntlClientProvider>,
  );
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
}

describe("a code an admin marked expired today", () => {
  it("reads as expired in the table and cannot be reported again", async () => {
    const row = await rowOf("ENDEDTODAY");
    expect(row).toContain("Expired");
    expect(row).not.toContain("Active");
    expect(row).not.toContain("Report ENDEDTODAY");
  });

  it("leaves a usable code active and open to reports", async () => {
    const row = await rowOf("NEWERCODE");
    expect(row).toContain("Active");
    expect(row).toContain("Report NEWERCODE");
  });

  it("is gone from the home page list, which shows the newest code first", () => {
    expect(homeCodes(TABLE, TODAY)).toEqual(["NEWERCODE", "OLDERCODE"]);
  });
});
