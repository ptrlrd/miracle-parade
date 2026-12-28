import { createTranslator } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";

const world = vi.hoisted(() => ({ currencies: [] as unknown[] }));

vi.mock("next-intl", async (original) => ({
  ...(await original<typeof import("next-intl")>()),
  useLocale: () => "eng",
}));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "eng",
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: "eng", messages: eng, namespace: namespace as never, timeZone: "UTC" }),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("@/app/components/ui/JumpRow", () => ({ JumpRow: () => null }));
vi.mock("@/app/components/data/StackedTable", () => ({ StackedTable: () => null }));
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  listEntities: async (kind: string) => (kind === "currency" ? world.currencies : []),
}));
vi.mock("@/lib/data-tables", async (original) => {
  const reward = [{ name: { eng: "Snowspring Archiboo" }, qty: 1 }];
  const rows = ["Catch fish", "Chat with Neighbors"].map((goal) => ({ goal: { eng: goal }, reward }));
  const columns = [
    { key: "goal", type: "text", label: { eng: "What to do" } },
    { key: "reward", type: "items", label: { eng: "Reward" } },
  ];
  return {
    ...(await original<typeof import("@/lib/data-tables")>()),
    getDataTable: async () => ({ title: { eng: "Dailies" }, sections: [{ id: "footprints", title: { eng: "Sets" }, columns, rows }] }),
  };
});

import { DailyTaskLists } from "./DailyTaskLists";

const page = async () => renderToStaticMarkup(await DailyTaskLists());

beforeEach(() => {
  world.currencies = [];
});

it("links the currency that every task pays to its page", async () => {
  world.currencies = [
    { id: "currency.snowspring-archiboo", slug: "snowspring-archiboo", kind: "currency", name: { eng: "Snowspring Archiboo" }, description: {} },
  ];
  expect(await page()).toContain(
    'Every task here pays 1 <a href="/currencies/snowspring-archiboo">Snowspring Archiboo</a>.',
  );
});

it("still names a currency that has no page", async () => {
  expect(await page()).toContain("Every task here pays 1 Snowspring Archiboo.");
});
